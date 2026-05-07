import { prisma } from '@/lib/prisma/client'
import { Prisma } from '@prisma/client'
import { UserProfile } from '@prisma/client'
import { getPaperScope } from '@/lib/auth/tenant'
import { generateLayout, computeLayoutHash } from '@/lib/answer-sheet/layout'
import { encodePayload, createSignedPayload } from '@/lib/answer-sheet/qr'
import { countBlanks } from '@/lib/question-content'

export async function listPapers(
  profile: UserProfile,
  page: number,
  pageSize: number,
) {
  const where = getPaperScope(profile)

  const [total, papers] = await Promise.all([
    prisma.paper.count({ where }),
    prisma.paper.findMany({
      where,
      include: {
        _count: { select: { paperQuestions: true } },
        creator: { select: { name: true } },
      },
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ])

  return { papers, total }
}

export async function createPaper(
  profile: UserProfile,
  data: {
    title: string
    subject: string
    questions: Array<{ questionId: string; score: number; isObjective: boolean }>
  },
) {
  const totalScore = data.questions.reduce((sum, q) => sum + q.score, 0)

  const paper = await prisma.paper.create({
    data: {
      schoolId: profile.schoolId,
      title: data.title,
      subject: data.subject as never,
      totalScore,
      creatorId: profile.id,
      paperQuestions: {
        create: data.questions.map((q, i) => ({
          questionId: q.questionId,
          sortOrder: i + 1,
          score: q.score,
          isObjective: q.isObjective,
        })),
      },
    },
    include: { paperQuestions: true },
  })

  return paper
}

export async function batchDeletePapers(profile: UserProfile, ids: string[], force: boolean) {
  if (profile.role === 'TEACHER') {
    const ownPapers = await prisma.paper.findMany({
      where: { id: { in: ids }, creatorId: profile.id },
      select: { id: true },
    })
    const ownIds = new Set(ownPapers.map((p) => p.id))
    const forbidden = ids.filter((id) => !ownIds.has(id))
    if (forbidden.length > 0) {
      throw new Error('只能删除自己创建的试卷')
    }
  }

  const papers = await prisma.paper.findMany({
    where: { id: { in: ids } },
    include: { _count: { select: { answerRecords: true } } },
  })

  const conflictPapers = papers.filter((p) => p._count.answerRecords > 0)
  if (conflictPapers.length > 0 && !force) {
    throw new Error(`${conflictPapers.length} 份试卷已有成绩记录`)
  }

  await prisma.$transaction(async (tx) => {
    const records = await tx.answerRecord.findMany({
      where: { paperId: { in: ids } },
      select: { id: true },
    })
    if (records.length > 0) {
      const recordIds = records.map((r) => r.id)
      await tx.answerDetail.deleteMany({ where: { answerRecordId: { in: recordIds } } })
      await tx.answerRecord.deleteMany({ where: { id: { in: recordIds } } })
    }
    await tx.paperQuestion.deleteMany({ where: { paperId: { in: ids } } })
    await tx.paper.deleteMany({ where: { id: { in: ids } } })
  })

  return ids.length
}

export async function getPaperDetail(profile: UserProfile, id: string) {
  const paper = await prisma.paper.findUnique({
    where: { id },
    include: {
      creator: { select: { name: true } },
      paperQuestions: {
        orderBy: { sortOrder: 'asc' },
        include: {
          question: {
            select: { id: true, content: true, questionType: true },
          },
        },
      },
    },
  })
  if (!paper) return null

  if (profile.role === 'TEACHER' && paper.creatorId !== profile.id) {
    return null
  }
  if (profile.role === 'SCHOOL_ADMIN' && paper.schoolId !== profile.schoolId) {
    return null
  }

  return paper
}

export async function deletePaper(profile: UserProfile, paperId: string, force: boolean) {
  const paper = await prisma.paper.findUnique({
    where: { id: paperId },
    include: { _count: { select: { answerRecords: true } } },
  })
  if (!paper) throw new Error('试卷不存在')

  if (profile.role === 'TEACHER' && paper.creatorId !== profile.id) {
    throw new Error('只能删除自己创建的试卷')
  }

  if (paper._count.answerRecords > 0 && !force) {
    throw new Error(`该试卷已有 ${paper._count.answerRecords} 条成绩记录，无法删除`)
  }

  await prisma.$transaction(async (tx) => {
    const records = await tx.answerRecord.findMany({
      where: { paperId },
      select: { id: true },
    })
    if (records.length > 0) {
      const ids = records.map((r) => r.id)
      await tx.answerDetail.deleteMany({ where: { answerRecordId: { in: ids } } })
      await tx.answerRecord.deleteMany({ where: { id: { in: ids } } })
    }
    await tx.paper.delete({ where: { id: paperId } })
  })
}

export async function publishPaper(
  profile: UserProfile,
  paperId: string,
  options?: {
    subjectiveHeights?: Record<string, number>
    questionTitleHeights?: Record<string, number>
    measuredSubjectiveRegions?: Record<string, { page: number; region: { x: number; y: number; width: number; height: number } }>
    measuredChoiceRegions?: Record<string, { page: number; region: { x: number; y: number; width: number; height: number }; bubbles: Array<{ option: string; x: number; y: number; r: number }> }>
    measuredStudentInfo?: { nameLine: { page: number; region: { x: number; y: number; width: number; height: number } }; numberLine: { page: number; region: { x: number; y: number; width: number; height: number } } }
    measuredFillBlankRegions?: Record<string, { page: number; region: { x: number; y: number; width: number; height: number }; blankIndex: number }[]>
  },
) {
  const paper = await prisma.paper.findUnique({
    where: { id: paperId },
    include: {
      paperQuestions: { orderBy: { sortOrder: 'asc' }, include: { question: true } },
    },
  })
  if (!paper) throw new Error('试卷不存在')
  if (paper.creatorId !== profile.id) throw new Error('无权限执行此操作')

  const layoutJson = generateLayout(
    paper.paperQuestions.map((pq) => ({
      questionId: pq.questionId,
      sortOrder: pq.sortOrder,
      isObjective: pq.isObjective,
      isFillBlank: pq.question.questionType === 'FILL_IN_BLANK',
      blankCount: pq.question.questionType === 'FILL_IN_BLANK' ? countBlanks(pq.question.content) : undefined,
      score: pq.score,
    })),
    {
      subjectiveHeights: options?.subjectiveHeights,
      questionTitleHeights: options?.questionTitleHeights,
      measuredSubjectiveRegions: options?.measuredSubjectiveRegions,
      measuredChoiceRegions: options?.measuredChoiceRegions,
      measuredStudentInfo: options?.measuredStudentInfo,
      measuredFillBlankRegions: options?.measuredFillBlankRegions,
    },
  )
  const layoutHash = computeLayoutHash(layoutJson)

  await prisma.answerSheetLayout.deleteMany({
    where: { paperId },
  })

  const created = await prisma.answerSheetLayout.create({
    data: {
      schoolId: profile.schoolId,
      paperId,
      layout: layoutJson as unknown as Prisma.InputJsonValue,
      layoutHash,
    },
  })

  const signedPayload = createSignedPayload(1, paperId, created.id, layoutHash)
  const qrPayload = encodePayload(signedPayload)

  return {
    layoutId: created.id,
    layoutHash,
    totalPages: layoutJson.totalPages,
    qrPayload,
  }
}

export async function updatePaper(
  profile: UserProfile,
  paperId: string,
  data: { title?: string; questionScores?: Array<{ questionId: string; score: number }> },
) {
  const paper = await prisma.paper.findUnique({
    where: { id: paperId },
    select: { creatorId: true, schoolId: true },
  })
  if (!paper) throw new Error('试卷不存在')

  if (profile.role === 'TEACHER' && paper.creatorId !== profile.id) {
    throw new Error('只能编辑自己创建的试卷')
  }
  if (profile.role === 'SCHOOL_ADMIN' && paper.schoolId !== profile.schoolId) {
    throw new Error('无权限执行此操作')
  }

  if (data.questionScores && data.questionScores.length > 0) {
    await prisma.$transaction(
      data.questionScores.map((qs) =>
        prisma.paperQuestion.updateMany({
          where: { paperId, questionId: qs.questionId },
          data: { score: qs.score },
        }),
      ),
    )

    const allPQ = await prisma.paperQuestion.findMany({
      where: { paperId },
      select: { score: true },
    })
    const newTotalScore = allPQ.reduce((sum, pq) => sum + pq.score, 0)
    await prisma.paper.update({
      where: { id: paperId },
      data: { totalScore: newTotalScore },
    })
  }

  const updated = await prisma.paper.update({
    where: { id: paperId },
    data: {
      ...(data.title ? { title: data.title } : {}),
    },
    include: {
      paperQuestions: {
        orderBy: { sortOrder: 'asc' },
        include: { question: { select: { id: true, content: true, questionType: true } } },
      },
    },
  })

  return updated
}

export async function duplicatePaper(
  profile: UserProfile,
  paperId: string,
) {
  const paper = await prisma.paper.findUnique({
    where: { id: paperId },
    include: { paperQuestions: { orderBy: { sortOrder: 'asc' } } },
  })
  if (!paper) throw new Error('试卷不存在')

  if (profile.role === 'TEACHER' && paper.creatorId !== profile.id) {
    throw new Error('只能复制自己创建的试卷')
  }
  if (profile.role === 'SCHOOL_ADMIN' && paper.schoolId !== profile.schoolId) {
    throw new Error('无权限执行此操作')
  }

  const newPaper = await prisma.paper.create({
    data: {
      schoolId: profile.schoolId,
      title: `${paper.title}（副本）`,
      subject: paper.subject,
      totalScore: paper.totalScore,
      creatorId: profile.id,
      paperQuestions: {
        create: paper.paperQuestions.map((pq) => ({
          questionId: pq.questionId,
          sortOrder: pq.sortOrder,
          score: pq.score,
          isObjective: pq.isObjective,
        })),
      },
    },
    include: { paperQuestions: true },
  })

  return newPaper
}
