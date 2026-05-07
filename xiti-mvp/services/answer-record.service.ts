import { prisma } from '@/lib/prisma/client'
import { Prisma, UserProfile, GradingStatus } from '@prisma/client'
import { deleteFile } from '@/services/upload.service'
import { getRecordScope } from '@/lib/auth/tenant'

export async function listRecords(
  profile: UserProfile,
  page: number,
  pageSize: number,
  filters?: {
    studentName?: string
    paperTitle?: string
    scoreStatus?: string
    dateFrom?: string
    dateTo?: string
    className?: string
    subject?: string
  },
) {
  const baseWhere = getRecordScope(profile)

  let where: Prisma.AnswerRecordWhereInput = baseWhere
  if (profile.role === 'TEACHER') {
    const classes = await prisma.teacherClass.findMany({
      where: { teacherId: profile.id },
      select: { className: true },
    })
    const classNames = classes.map((c) => c.className)
    if (classNames.length === 0) {
      return { records: [], total: 0 }
    }
    const studentsInClasses = await prisma.userProfile.findMany({
      where: { schoolId: profile.schoolId, className: { in: classNames } },
      select: { id: true },
    })
    const studentIds = studentsInClasses.map((s) => s.id)
    if (studentIds.length === 0) {
      return { records: [], total: 0 }
    }
    where = { ...baseWhere, studentId: { in: studentIds } }
  }

  if (filters?.studentName) {
    where.studentName = { contains: filters.studentName, mode: 'insensitive' }
  }
  if (filters?.paperTitle) {
    where.paper = { title: { contains: filters.paperTitle, mode: 'insensitive' } }
  }
  if (filters?.scoreStatus) {
    where.scoreStatus = filters.scoreStatus as Prisma.EnumScoreStatusFilter
  }
  if (filters?.dateFrom || filters?.dateTo) {
    where.gradedAt = {
      ...(filters.dateFrom ? { gte: new Date(filters.dateFrom) } : {}),
      ...(filters.dateTo ? { lte: new Date(filters.dateTo) } : {}),
    }
  }

  if (filters?.className) {
    const studentsInClass = await prisma.userProfile.findMany({
      where: { schoolId: profile.schoolId, className: filters.className, role: 'STUDENT' },
      select: { id: true },
    })
    const studentIds = studentsInClass.map((s) => s.id)
    where.studentId = { in: studentIds }
  }

  if (filters?.subject) {
    where.paper = {
      ...(where.paper as Prisma.PaperWhereInput ?? {}),
      subject: filters.subject as Prisma.EnumSubjectFilter,
    }
  }

  const [total, records] = await Promise.all([
    prisma.answerRecord.count({ where }),
    prisma.answerRecord.findMany({
      where,
      include: { paper: { select: { title: true } } },
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ])

  return { records, total }
}

export async function batchDeleteRecords(profile: UserProfile, ids: string[]) {
  const scope = getRecordScope(profile)
  const scopedIds = await prisma.answerRecord.findMany({
    where: { id: { in: ids }, ...scope },
    select: { id: true },
  })
  const allowedIds = scopedIds.map((r) => r.id)

  if (allowedIds.length === 0) return 0

  const details = await prisma.answerDetail.findMany({
    where: { answerRecordId: { in: allowedIds } },
    select: { regionImageUrl: true },
  })
  const paths = details
    .map((d) => d.regionImageUrl)
    .filter((url): url is string => !!url && !url.startsWith('http'))

  if (paths.length > 0) {
    await deleteFile(paths)
  }

  const result = await prisma.answerRecord.deleteMany({
    where: { id: { in: allowedIds } },
  })
  return result.count
}

export async function batchFinalizeRecords(profile: UserProfile, ids: string[]) {
  const scope = getRecordScope(profile)
  const scopedIds = await prisma.answerRecord.findMany({
    where: { id: { in: ids }, scoreStatus: 'PENDING_REVIEW', ...scope },
    select: { id: true },
  })
  const allowedIds = scopedIds.map((r) => r.id)
  if (allowedIds.length === 0) return 0

  await prisma.$transaction([
    prisma.answerDetail.updateMany({
      where: { answerRecordId: { in: allowedIds }, scoreStatus: 'PENDING_REVIEW' },
      data: { scoreStatus: 'FINAL', needsReview: false },
    }),
    prisma.answerRecord.updateMany({
      where: { id: { in: allowedIds } },
      data: { scoreStatus: 'FINAL' },
    }),
  ])

  return allowedIds.length
}

export async function getRecordDetail(profile: UserProfile, id: string) {
  const record = await prisma.answerRecord.findUnique({
    where: { id },
    include: {
      paper: { select: { title: true, totalScore: true } },
      answerDetails: { orderBy: { id: 'asc' } },
    },
  })

  if (!record) return null

  if (profile.role === 'STUDENT' && record.studentId !== profile.id) {
    return null
  }

  if (profile.role === 'TEACHER' && record.schoolId !== profile.schoolId) {
    return null
  }

  if (profile.role === 'SCHOOL_ADMIN' && record.schoolId !== profile.schoolId) {
    return null
  }

  const questionIds = record.answerDetails.map((d) => d.questionId)
  const paperQuestions = await prisma.paperQuestion.findMany({
    where: {
      paperId: record.paperId,
      questionId: { in: questionIds },
    },
    include: {
      question: { select: { content: true, questionType: true, answer: true } },
    },
  })

  const questionMap = new Map(paperQuestions.map((pq) => [pq.questionId, pq]))

  const details = record.answerDetails.map((d) => ({
    id: d.id,
    questionId: d.questionId,
    studentAnswer: d.studentAnswer,
    isCorrect: d.isCorrect,
    score: d.score,
    fullScore: d.fullScore,
    scoreStatus: d.scoreStatus,
    aiComment: d.aiComment,
    needsReview: d.needsReview,
    questionContent: questionMap.get(d.questionId)?.question.content ?? '',
    questionType: questionMap.get(d.questionId)?.question.questionType ?? '',
    questionAnswer: questionMap.get(d.questionId)?.question.answer ?? null,
    sortOrder: questionMap.get(d.questionId)?.sortOrder ?? 0,
  }))

  const { answerDetails: _answerDetails, ...recordData } = record

  return { ...recordData, details }
}

export async function deleteRecord(profile: UserProfile, id: string) {
  const record = await prisma.answerRecord.findUnique({
    where: { id },
    select: { schoolId: true, studentId: true },
  })

  if (!record) return

  if (profile.role === 'TEACHER' && record.schoolId !== profile.schoolId) {
    throw new Error('无权限执行此操作')
  }

  if (profile.role === 'SCHOOL_ADMIN' && record.schoolId !== profile.schoolId) {
    throw new Error('无权限执行此操作')
  }

  const details = await prisma.answerDetail.findMany({
    where: { answerRecordId: id },
    select: { regionImageUrl: true },
  })
  const paths = details
    .map((d) => d.regionImageUrl)
    .filter((url): url is string => !!url && !url.startsWith('http'))

  if (paths.length > 0) {
    await deleteFile(paths)
  }

  await prisma.answerRecord.delete({ where: { id } })
}

export async function listStudentGrades(profile: UserProfile, page: number, pageSize: number) {
  const where = { studentId: profile.id, status: GradingStatus.COMPLETED }
  const [total, records] = await Promise.all([
    prisma.answerRecord.count({ where }),
    prisma.answerRecord.findMany({
      where,
      include: {
        paper: { select: { title: true, subject: true, totalScore: true } },
      },
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ])

  return { records, total }
}

export async function listWrongBook(
  profile: UserProfile,
  filters: { subject?: string; knowledgePointId?: number; mastered?: boolean; page: number; pageSize: number },
) {
  const detailWhere: Prisma.AnswerDetailWhereInput = {
    OR: [{ isCorrect: false }, { isCorrect: null }],
    ...(filters.mastered === false ? { mastered: false } : {}),
    ...(filters.mastered === true ? { mastered: true } : {}),
  }

  if (filters.knowledgePointId) {
    const questionIds = await prisma.questionKnowledgePoint.findMany({
      where: { knowledgePointId: filters.knowledgePointId },
      select: { questionId: true },
    })
    const qIds = questionIds.map((q) => q.questionId)
    detailWhere.questionId = { in: qIds }
  }

  const where: Prisma.AnswerRecordWhereInput = {
    studentId: profile.id,
    ...(filters.subject ? { paper: { subject: filters.subject as never } } : {}),
    answerDetails: { some: detailWhere },
  }

  const [total, records] = await Promise.all([
    prisma.answerRecord.count({ where }),
    prisma.answerRecord.findMany({
      where,
      include: {
        paper: { select: { title: true, subject: true } },
        answerDetails: {
          where: detailWhere,
        },
      },
      orderBy: { createdAt: 'desc' },
      skip: (filters.page - 1) * filters.pageSize,
      take: filters.pageSize,
    }),
  ])

  const wrongItems = []
  for (const record of records) {
    for (const detail of record.answerDetails) {
      const question = await prisma.question.findUnique({
        where: { id: detail.questionId },
        include: {
          knowledgePoints: { include: { knowledgePoint: true } },
        },
      })
      if (question) {
        wrongItems.push({
          ...detail,
          answerRecord: { paper: record.paper },
          question,
        })
      }
    }
  }

  return { wrongItems, total }
}

export async function toggleMastered(profile: UserProfile, detailId: number) {
  const detail = await prisma.answerDetail.findUnique({
    where: { id: detailId },
    include: { answerRecord: { select: { studentId: true } } },
  })
  if (!detail) throw new Error('答题明细不存在')
  if (detail.answerRecord.studentId !== profile.id) {
    throw new Error('无权限执行此操作')
  }

  const updated = await prisma.answerDetail.update({
    where: { id: detailId },
    data: { mastered: !detail.mastered },
  })
  return updated
}

export async function getWrongBookStats(profile: UserProfile) {
  const wrongDetails = await prisma.answerDetail.findMany({
    where: {
      OR: [{ isCorrect: false }, { isCorrect: null }],
      answerRecord: { studentId: profile.id },
    },
    select: {
      questionId: true,
      mastered: true,
    },
  })

  const questionIds = [...new Set(wrongDetails.map((d) => d.questionId))]
  const questionKnowledgePoints = await prisma.questionKnowledgePoint.findMany({
    where: { questionId: { in: questionIds } },
    include: { knowledgePoint: { select: { id: true, name: true, subject: true } } },
  })

  const kpMap = new Map<string, { id: number; name: string; subject: string; count: number; masteredCount: number }>()
  for (const qkp of questionKnowledgePoints) {
    const kp = qkp.knowledgePoint
    const existing = kpMap.get(kp.name)
    if (existing) {
      existing.count += wrongDetails.filter((d) => d.questionId === qkp.questionId).length
      existing.masteredCount += wrongDetails.filter((d) => d.questionId === qkp.questionId && d.mastered).length
    } else {
      kpMap.set(kp.name, {
        id: kp.id,
        name: kp.name,
        subject: kp.subject,
        count: wrongDetails.filter((d) => d.questionId === qkp.questionId).length,
        masteredCount: wrongDetails.filter((d) => d.questionId === qkp.questionId && d.mastered).length,
      })
    }
  }

  return Array.from(kpMap.values()).sort((a, b) => b.count - a.count)
}

export async function getClassAverage(profile: UserProfile) {
  const student = await prisma.userProfile.findUnique({
    where: { id: profile.id },
    select: { schoolId: true, className: true },
  })
  if (!student?.className) return []

  const classmates = await prisma.userProfile.findMany({
    where: { schoolId: student.schoolId, className: student.className, role: 'STUDENT' },
    select: { id: true },
  })
  const classmateIds = classmates.map((c) => c.id)

  const records = await prisma.answerRecord.findMany({
    where: { studentId: { in: classmateIds }, scoreStatus: 'FINAL' },
    select: {
      paperId: true,
      totalScore: true,
      fullScore: true,
    },
  })

  const paperMap = new Map<string, { totalScore: number; fullScore: number; count: number }>()
  for (const r of records) {
    const existing = paperMap.get(r.paperId)
    if (existing) {
      existing.totalScore += r.totalScore
      existing.fullScore += r.fullScore
      existing.count += 1
    } else {
      paperMap.set(r.paperId, { totalScore: r.totalScore, fullScore: r.fullScore, count: 1 })
    }
  }

  const myRecords = await prisma.answerRecord.findMany({
    where: { studentId: profile.id, status: GradingStatus.COMPLETED },
    include: { paper: { select: { title: true, subject: true } } },
    orderBy: { createdAt: 'asc' },
  })

  return myRecords.map((r) => {
    const classData = paperMap.get(r.paperId)
    const classAvg = classData && classData.count > 0
      ? (classData.totalScore / classData.count)
      : 0
    const classAvgRate = classData && classData.fullScore > 0 && classData.count > 0
      ? (classData.totalScore / classData.count / (classData.fullScore / classData.count) * 100)
      : 0
    return {
      recordId: r.id,
      paperTitle: r.paper.title,
      paperId: r.paperId,
      subject: r.paper.subject,
      myScore: r.totalScore,
      myFullScore: r.fullScore,
      myScoreRate: r.fullScore > 0 ? (r.totalScore / r.fullScore * 100) : 0,
      classAvgScore: classAvg,
      classAvgRate: classAvgRate,
      scoreStatus: r.scoreStatus,
      createdAt: r.createdAt,
    }
  })
}

export async function getStudentDashboardStats(profile: UserProfile) {
  const [examCount, records, pendingReviewCount, recentWrongDetails] = await Promise.all([
    prisma.answerRecord.count({ where: { studentId: profile.id } }),
    prisma.answerRecord.findMany({
      where: { studentId: profile.id, scoreStatus: 'FINAL' },
      select: { totalScore: true, fullScore: true },
    }),
    prisma.answerRecord.count({
      where: { studentId: profile.id, scoreStatus: 'PENDING_REVIEW' },
    }),
    prisma.answerDetail.findMany({
      where: {
        OR: [{ isCorrect: false }, { isCorrect: null }],
        mastered: false,
        answerRecord: { studentId: profile.id },
      },
      include: {
        answerRecord: { select: { paper: { select: { title: true } } } },
      },
      orderBy: { id: 'desc' },
      take: 5,
    }),
  ])

  const avgScore = records.length > 0
    ? (records.reduce((sum, r) => sum + (r.fullScore > 0 ? r.totalScore / r.fullScore : 0), 0) / records.length * 100).toFixed(1)
    : '-'

  const wrongCount = await prisma.answerDetail.count({
    where: { OR: [{ isCorrect: false }, { isCorrect: null }], answerRecord: { studentId: profile.id } },
  })

  const recentWrongItems = []
  for (const detail of recentWrongDetails) {
    const question = await prisma.question.findUnique({
      where: { id: detail.questionId },
      include: { knowledgePoints: { include: { knowledgePoint: true } } },
    })
    if (question) {
      recentWrongItems.push({
        id: detail.id,
        questionId: detail.questionId,
        studentAnswer: detail.studentAnswer,
        score: detail.score,
        fullScore: detail.fullScore,
        paperTitle: detail.answerRecord.paper.title,
        questionContent: question.content,
        knowledgePoints: question.knowledgePoints.map((kp) => kp.knowledgePoint.name),
      })
    }
  }

  const allWrongDetails = await prisma.answerDetail.findMany({
    where: {
      OR: [{ isCorrect: false }, { isCorrect: null }],
      answerRecord: { studentId: profile.id },
    },
    select: { questionId: true, mastered: true },
  })

  const allCorrectDetails = await prisma.answerDetail.findMany({
    where: {
      isCorrect: true,
      answerRecord: { studentId: profile.id },
    },
    select: { questionId: true },
  })

  const allQuestionIds = [...new Set([...allWrongDetails.map((d) => d.questionId), ...allCorrectDetails.map((d) => d.questionId)])]
  const questionKnowledgePoints = await prisma.questionKnowledgePoint.findMany({
    where: { questionId: { in: allQuestionIds } },
    include: { knowledgePoint: { select: { id: true, name: true, subject: true } } },
  })

  const kpStatsMap = new Map<string, { name: string; subject: string; wrong: number; correct: number; mastered: number }>()
  for (const qkp of questionKnowledgePoints) {
    const kp = qkp.knowledgePoint
    const existing = kpStatsMap.get(kp.name)
    const isWrong = allWrongDetails.some((d) => d.questionId === qkp.questionId)
    const isCorrect = allCorrectDetails.some((d) => d.questionId === qkp.questionId)
    const isMastered = allWrongDetails.some((d) => d.questionId === qkp.questionId && d.mastered)

    if (existing) {
      if (isWrong) existing.wrong += 1
      if (isCorrect) existing.correct += 1
      if (isMastered) existing.mastered += 1
    } else {
      kpStatsMap.set(kp.name, {
        name: kp.name,
        subject: kp.subject,
        wrong: isWrong ? 1 : 0,
        correct: isCorrect ? 1 : 0,
        mastered: isMastered ? 1 : 0,
      })
    }
  }

  const knowledgePointStats = Array.from(kpStatsMap.values()).map((kp) => ({
    ...kp,
    masteryRate: kp.wrong + kp.correct > 0
      ? Math.round((kp.correct + kp.mastered) / (kp.wrong + kp.correct) * 100)
      : 0,
  }))

  return {
    examCount,
    avgScore,
    wrongCount,
    pendingReviewCount,
    recentWrongItems,
    knowledgePointStats,
  }
}

export async function updateAnswerDetail(
  profile: UserProfile,
  recordId: string,
  detailId: number,
  data: { score?: number; aiComment?: string },
) {
  const record = await prisma.answerRecord.findUnique({
    where: { id: recordId },
    select: { schoolId: true },
  })
  if (!record) throw new Error('记录不存在')

  if (profile.role === 'TEACHER' && record.schoolId !== profile.schoolId) {
    throw new Error('无权限执行此操作')
  }

  const detail = await prisma.answerDetail.findUnique({
    where: { id: detailId },
  })
  if (!detail || detail.answerRecordId !== recordId) {
    throw new Error('答题明细不存在')
  }

  const updateData: Prisma.AnswerDetailUpdateInput = {}
  if (data.score !== undefined) {
    updateData.score = data.score
    updateData.isCorrect = data.score >= detail.fullScore
  }
  if (data.aiComment !== undefined) {
    updateData.aiComment = data.aiComment
  }

  const updated = await prisma.answerDetail.update({
    where: { id: detailId },
    data: updateData,
  })

  const allDetails = await prisma.answerDetail.findMany({
    where: { answerRecordId: recordId },
  })
  const newTotalScore = allDetails.reduce((sum, d) => sum + d.score, 0)
  const allFinal = allDetails.every((d) => d.scoreStatus === 'FINAL')

  await prisma.answerRecord.update({
    where: { id: recordId },
    data: {
      totalScore: newTotalScore,
      ...(allFinal ? { scoreStatus: 'FINAL' } : {}),
    },
  })

  return updated
}

export async function finalizeRecord(
  profile: UserProfile,
  recordId: string,
) {
  const record = await prisma.answerRecord.findUnique({
    where: { id: recordId },
    select: { schoolId: true, scoreStatus: true },
  })
  if (!record) throw new Error('记录不存在')

  if (profile.role === 'TEACHER' && record.schoolId !== profile.schoolId) {
    throw new Error('无权限执行此操作')
  }

  if (record.scoreStatus === 'FINAL') {
    throw new Error('该记录已定稿')
  }

  await prisma.$transaction([
    prisma.answerDetail.updateMany({
      where: { answerRecordId: recordId, scoreStatus: 'PENDING_REVIEW' },
      data: { scoreStatus: 'FINAL', needsReview: false },
    }),
    prisma.answerRecord.update({
      where: { id: recordId },
      data: { scoreStatus: 'FINAL' },
    }),
  ])

  return { success: true }
}

export async function regradeAnswerDetail(
  profile: UserProfile,
  recordId: string,
  detailId: number,
) {
  const record = await prisma.answerRecord.findUnique({
    where: { id: recordId },
    select: { schoolId: true, paperId: true },
  })
  if (!record) throw new Error('记录不存在')

  if (profile.role === 'TEACHER' && record.schoolId !== profile.schoolId) {
    throw new Error('无权限执行此操作')
  }

  const detail = await prisma.answerDetail.findUnique({
    where: { id: detailId },
  })
  if (!detail || detail.answerRecordId !== recordId) {
    throw new Error('答题明细不存在')
  }

  const pq = await prisma.paperQuestion.findFirst({
    where: { paperId: record.paperId, questionId: detail.questionId },
    include: { question: true },
  })
  if (!pq) throw new Error('试卷题目关联不存在')

  const { gradeWithAI, gradeFillBlankWithAI } = await import('@/services/ai-grading.service')

  let result: { score: number; comment: string; needsReview: boolean }

  if (pq.question.questionType === 'FILL_IN_BLANK') {
    const answerParts = (pq.question.answer as { parts: Array<{ order: number; answer: string; acceptAnswers?: string[] }> }).parts
    const blankMap = new Map<number, string>()
    const answers = detail.studentAnswer.split('；')
    answers.forEach((ans, i) => blankMap.set(i, ans))
    result = await gradeFillBlankWithAI(pq.question.content, answerParts, blankMap, pq.score)
  } else if (pq.isObjective) {
    const correctAnswer = (pq.question.answer as { parts: Array<{ answer: string }> }).parts[0]?.answer
    const isCorrect = detail.studentAnswer.trim().toUpperCase() === correctAnswer?.trim().toUpperCase()
    result = {
      score: isCorrect ? pq.score : 0,
      comment: isCorrect ? '回答正确' : `正确答案：${correctAnswer}`,
      needsReview: false,
    }
  } else {
    const standardAnswer = (pq.question.answer as { parts: Array<{ answer: string; rubric?: string[] }> }).parts[0]
    result = await gradeWithAI(pq.question.content, standardAnswer, detail.studentAnswer, pq.score)
  }

  const updated = await prisma.answerDetail.update({
    where: { id: detailId },
    data: {
      score: result.score,
      isCorrect: result.score >= pq.score * 0.9,
      aiComment: result.comment,
      needsReview: true,
      scoreStatus: 'PENDING_REVIEW',
    },
  })

  const allDetails = await prisma.answerDetail.findMany({
    where: { answerRecordId: recordId },
  })
  const newTotalScore = allDetails.reduce((sum, d) => sum + d.score, 0)

  await prisma.answerRecord.update({
    where: { id: recordId },
    data: {
      totalScore: newTotalScore,
      scoreStatus: 'PENDING_REVIEW',
    },
  })

  return updated
}
