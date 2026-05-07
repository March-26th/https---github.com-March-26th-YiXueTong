import { prisma } from '@/lib/prisma/client'
import { Prisma } from '@prisma/client'
import { UserProfile } from '@prisma/client'

type BankType = 'PERSONAL' | 'SCHOOL' | 'PUBLIC'

export async function listQuestions(
  profile: UserProfile,
  filters: {
    subject?: string
    questionType?: string
    difficulty?: string
    knowledgePointId?: string
    bankType?: BankType
    q?: string
    page: number
    pageSize: number
  },
) {
  let scopeIds: string[] | null = null

  if (profile.role !== 'SUPER_ADMIN') {
    const schoolCondition = profile.schoolId != null
      ? Prisma.sql`OR ("scope_type" = 'SCHOOL' AND "scope_id" = ${String(profile.schoolId)})`
      : Prisma.empty

    const personalCondition = profile.role === 'TEACHER'
      ? Prisma.sql`OR ("scope_type" = 'PERSONAL' AND "scope_id" = ${profile.id})`
      : Prisma.empty

    const scopeRows = await prisma.$queryRaw<Array<{ question_id: string }>>`
      SELECT DISTINCT "question_id" FROM "question_bank"
      WHERE ("scope_type" = 'PUBLIC' AND "scope_id" = '')
        ${schoolCondition}
        ${personalCondition}
    `
    scopeIds = scopeRows.map((r) => r.question_id)
    if (scopeIds.length === 0) {
      return { questions: [], total: 0 }
    }
  }

  let searchIds: string[] | null = null
  let searchRankMap: Map<string, number> | null = null
  if (filters.q) {
    const rows = await prisma.$queryRaw<Array<{ id: string; rank: number }>>`
      SELECT id,
        ts_rank("content_plain_tsvector", to_tsquery('simple', ${filters.q + ':*'})) +
        CASE WHEN "content_plain" ILIKE ${'%' + filters.q + '%'} THEN 0.1 ELSE 0 END AS rank
      FROM "question"
      WHERE "content_plain_tsvector" @@ to_tsquery('simple', ${filters.q + ':*'})
        OR "content_plain" ILIKE ${'%' + filters.q + '%'}
      ORDER BY rank DESC
    `
    searchIds = rows.map((r) => r.id)
    searchRankMap = new Map(rows.map((r) => [r.id, r.rank]))
    if (searchIds.length === 0) {
      return { questions: [], total: 0 }
    }
  }

  const idFilter = (() => {
    let ids: string[] | null = null
    if (scopeIds !== null) ids = scopeIds
    if (searchIds !== null) {
      const searchSet = new Set(searchIds)
      ids = ids ? ids.filter((id) => searchSet.has(id)) : searchIds
    }
    if (ids !== null && ids.length === 0) return { none: true }
    if (ids !== null) return { id: { in: ids } }
    return {}
  })()

  if ('none' in idFilter) {
    return { questions: [], total: 0 }
  }

  let bankTypeFilter: Prisma.QuestionWhereInput = {}
  if (filters.bankType === 'PERSONAL') {
    bankTypeFilter = profile.role === 'SUPER_ADMIN'
      ? { questionBanks: { some: { scopeType: 'PERSONAL' } } }
      : { questionBanks: { some: { scopeType: 'PERSONAL', scopeId: profile.id } } }
  } else if (filters.bankType === 'SCHOOL') {
    if (profile.role === 'SUPER_ADMIN') {
      bankTypeFilter = { questionBanks: { some: { scopeType: 'SCHOOL' } } }
    } else if (profile.role === 'SCHOOL_ADMIN') {
      bankTypeFilter = {
        OR: [
          { questionBanks: { some: { scopeType: 'SCHOOL', scopeId: String(profile.schoolId) } } },
          { status: 'PENDING_REVIEW', schoolId: profile.schoolId },
        ],
      }
    } else {
      bankTypeFilter = { questionBanks: { some: { scopeType: 'SCHOOL', scopeId: String(profile.schoolId) } } }
    }
  } else if (filters.bankType === 'PUBLIC') {
    bankTypeFilter = { questionBanks: { some: { scopeType: 'PUBLIC' } } }
  }

  const where: Prisma.QuestionWhereInput = {
    ...(idFilter as Prisma.QuestionWhereInput),
    ...bankTypeFilter,
    ...(filters.subject ? { subject: filters.subject as Prisma.EnumSubjectFilter } : {}),
    ...(filters.questionType ? { questionType: filters.questionType as Prisma.EnumQuestionTypeFilter } : {}),
    ...(filters.difficulty ? { difficulty: Number(filters.difficulty) } : {}),
    ...(filters.knowledgePointId
      ? { knowledgePoints: { some: { knowledgePointId: Number(filters.knowledgePointId) } } }
      : {}),
  }

  const [total, questions] = await Promise.all([
    prisma.question.count({ where }),
    prisma.question.findMany({
      where,
      include: {
        knowledgePoints: { include: { knowledgePoint: true } },
        creator: { select: { name: true } },
        questionBanks: true,
      },
      orderBy: { createdAt: 'desc' },
      skip: (filters.page - 1) * filters.pageSize,
      take: filters.pageSize,
    }),
  ])

  const sortedQuestions = searchRankMap
    ? [...questions].sort((a, b) => (searchRankMap!.get(b.id) ?? 0) - (searchRankMap!.get(a.id) ?? 0))
    : questions

  return { questions: sortedQuestions, total }
}

export async function createQuestion(
  profile: UserProfile,
  data: {
    subject: string
    questionType: string
    content: string
    contentPlain?: string
    answer: Record<string, unknown>
    explanation?: Record<string, unknown>
    difficulty: number
    source?: string
    knowledgePointIds?: number[]
    bankType?: BankType
  },
) {
  const contentPlain = data.contentPlain ?? data.content.replace(/\$[^$]+\$/g, '[公式]').replace(/\n/g, ' ')

  const allowed = await prisma.subjectQuestionType.findUnique({
    where: { subject_questionType: { subject: data.subject as never, questionType: data.questionType as never } },
  })
  if (!allowed) {
    throw new Error(`学科 ${data.subject} 不支持题型 ${data.questionType}`)
  }

  let bankScope: BankType
  let schoolId: number | null = profile.schoolId

  if (profile.role === 'TEACHER') {
    bankScope = 'PERSONAL'
  } else if (profile.role === 'SCHOOL_ADMIN') {
    bankScope = 'SCHOOL'
  } else {
    bankScope = data.bankType ?? 'PUBLIC'
    if (bankScope === 'PUBLIC') {
      schoolId = null
    }
  }

  const question = await prisma.question.create({
    data: {
      content: data.content,
      contentPlain,
      subject: data.subject as never,
      questionType: data.questionType as never,
      answer: data.answer as Prisma.InputJsonValue,
      explanation: data.explanation ? (data.explanation as Prisma.InputJsonValue) : undefined,
      difficulty: data.difficulty,
      source: data.source,
      schoolId,
      creatorId: profile.id,
      ...(data.knowledgePointIds?.length
        ? { knowledgePoints: { create: data.knowledgePointIds.map((id) => ({ knowledgePointId: id })) } }
        : {}),
      questionBanks: {
        create: {
          scopeType: bankScope,
          scopeId: bankScope === 'PERSONAL'
            ? profile.id
            : bankScope === 'SCHOOL'
              ? String(profile.schoolId)
              : '',
          addedBy: profile.id,
        },
      },
    },
    include: { knowledgePoints: { include: { knowledgePoint: true } }, questionBanks: true },
  })

  return question
}

export async function batchDeleteQuestions(profile: UserProfile, ids: string[]) {
  if (profile.role === 'TEACHER') {
    const ownQuestions = await prisma.question.findMany({
      where: { id: { in: ids }, creatorId: profile.id },
      select: { id: true },
    })
    const ownIds = new Set(ownQuestions.map((q) => q.id))
    const forbidden = ids.filter((id) => !ownIds.has(id))
    if (forbidden.length > 0) {
      throw new Error('只能删除自己创建的题目')
    }
  }

  if (profile.role === 'SCHOOL_ADMIN') {
    const schoolQuestions = await prisma.question.findMany({
      where: { id: { in: ids }, schoolId: profile.schoolId },
      select: { id: true },
    })
    const schoolIds = new Set(schoolQuestions.map((q) => q.id))
    const forbidden = ids.filter((id) => !schoolIds.has(id))
    if (forbidden.length > 0) {
      throw new Error('只能删除本校题目')
    }
  }

  await prisma.questionKnowledgePoint.deleteMany({
    where: { questionId: { in: ids } },
  })
  const result = await prisma.question.deleteMany({
    where: { id: { in: ids } },
  })
  return result.count
}

export async function batchApproveQuestions(
  profile: UserProfile,
  ids: string[],
  action: 'approve' | 'reject',
  rejectReason?: string,
) {
  const whereClause: Prisma.QuestionWhereInput = {
    id: { in: ids },
    status: 'PENDING_REVIEW',
    ...(profile.role === 'SCHOOL_ADMIN' ? { schoolId: profile.schoolId } : {}),
  }

  if (action === 'approve') {
    const questions = await prisma.question.findMany({ where: whereClause, select: { id: true } })
    const result = await prisma.question.updateMany({
      where: whereClause,
      data: { status: 'PUBLISHED' },
    })

    if (questions.length > 0) {
      await prisma.questionBank.createMany({
        data: questions.map((q) => ({
          questionId: q.id,
          scopeType: 'SCHOOL' as const,
          scopeId: String(profile.schoolId),
          addedBy: profile.id,
        })),
        skipDuplicates: true,
      })
    }

    return { updated: result.count }
  } else {
    const result = await prisma.question.updateMany({
      where: whereClause,
      data: { status: 'DRAFT', rejectReason: rejectReason ?? null },
    })
    return { rejected: result.count }
  }
}

export async function getQuestion(profile: UserProfile, id: string) {
  const question = await prisma.question.findUnique({
    where: { id },
    include: {
      knowledgePoints: { include: { knowledgePoint: true } },
      creator: { select: { name: true } },
      questionBanks: true,
    },
  })
  if (!question) return null

  if (profile.role === 'TEACHER') {
    const inPersonalBank = question.questionBanks.some(
      (b) => b.scopeType === 'PERSONAL' && b.scopeId === profile.id,
    )
    const inSchoolBank = question.questionBanks.some(
      (b) => b.scopeType === 'SCHOOL' && b.scopeId === String(profile.schoolId),
    )
    const inPublicBank = question.questionBanks.some((b) => b.scopeType === 'PUBLIC')
    if (!inPersonalBank && !inSchoolBank && !inPublicBank) {
      return null
    }
  }

  return question
}

export async function updateQuestion(
  profile: UserProfile,
  id: string,
  data: {
    content?: string
    contentPlain?: string
    subject?: string
    questionType?: string
    answer?: Record<string, unknown>
    explanation?: Record<string, unknown>
    difficulty?: number
    source?: string
    status?: 'DRAFT' | 'PENDING_REVIEW' | 'PUBLISHED'
    rejectReason?: string | null
    knowledgePointIds?: number[]
  },
) {
  if (profile.role === 'TEACHER') {
    const existing = await prisma.question.findUnique({ where: { id }, select: { creatorId: true } })
    if (!existing || existing.creatorId !== profile.id) {
      throw new Error('无权限执行此操作')
    }
  }

  if (profile.role === 'SCHOOL_ADMIN') {
    const existing = await prisma.question.findUnique({ where: { id }, select: { schoolId: true } })
    if (!existing || existing.schoolId !== profile.schoolId) {
      throw new Error('无权限执行此操作')
    }
  }

  const { knowledgePointIds, answer, explanation, subject, questionType, ...rest } = data

  const question = await prisma.question.update({
    where: { id },
    data: {
      ...rest,
      ...(subject !== undefined ? { subject: subject as never } : {}),
      ...(questionType !== undefined ? { questionType: questionType as never } : {}),
      ...(answer !== undefined ? { answer: answer as Prisma.InputJsonValue } : {}),
      ...(explanation !== undefined ? { explanation: explanation as Prisma.InputJsonValue } : {}),
      ...(knowledgePointIds !== undefined
        ? {
            knowledgePoints: {
              deleteMany: {},
              create: knowledgePointIds.map((kpId) => ({ knowledgePointId: kpId })),
            },
          }
        : {}),
      ...(rest.status === 'PUBLISHED' && profile.role === 'SCHOOL_ADMIN' && profile.schoolId
        ? {
            questionBanks: {
              connectOrCreate: {
                where: { questionId_scopeType_scopeId: { questionId: id, scopeType: 'SCHOOL', scopeId: String(profile.schoolId) } },
                create: { scopeType: 'SCHOOL', scopeId: String(profile.schoolId) },
              },
            },
          }
        : {}),
    },
    include: { knowledgePoints: { include: { knowledgePoint: true } }, questionBanks: true },
  })

  return question
}

export async function deleteQuestion(profile: UserProfile, id: string) {
  if (profile.role === 'TEACHER') {
    const existing = await prisma.question.findUnique({ where: { id }, select: { creatorId: true } })
    if (!existing || existing.creatorId !== profile.id) {
      throw new Error('无权限执行此操作')
    }
  }

  if (profile.role === 'SCHOOL_ADMIN') {
    const existing = await prisma.question.findUnique({ where: { id }, select: { schoolId: true } })
    if (!existing || existing.schoolId !== profile.schoolId) {
      throw new Error('无权限执行此操作')
    }
  }

  await prisma.question.delete({ where: { id } })
}

export async function submitQuestionForReview(
  profile: UserProfile,
  questionId: string,
) {
  const question = await prisma.question.findUnique({
    where: { id: questionId },
  })
  if (!question) throw new Error('题目不存在')

  if (profile.role === 'TEACHER' && question.creatorId !== profile.id) {
    throw new Error('只能提交自己创建的题目')
  }

  if (question.status !== 'DRAFT') {
    throw new Error('只有草稿状态的题目可以提交审核')
  }

  const updated = await prisma.question.update({
    where: { id: questionId },
    data: {
      status: 'PENDING_REVIEW',
    },
  })

  return updated
}
