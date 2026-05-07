import { prisma } from '@/lib/prisma/client'
import { UserProfile } from '@prisma/client'

export async function addToSchoolBank(
  profile: UserProfile,
  questionId: string,
  schoolId: number,
) {
  if (profile.role !== 'SCHOOL_ADMIN' && profile.role !== 'SUPER_ADMIN') {
    throw new Error('无权限执行此操作')
  }

  const question = await prisma.question.findUnique({ where: { id: questionId } })
  if (!question) throw new Error('题目不存在')

  const existing = await prisma.questionBank.findUnique({
    where: {
      questionId_scopeType_scopeId: {
        questionId,
        scopeType: 'SCHOOL',
        scopeId: String(schoolId),
      },
    },
  })
  if (existing) throw new Error('该题目已在校本题库中')

  return prisma.questionBank.create({
    data: {
      questionId,
      scopeType: 'SCHOOL',
      scopeId: String(schoolId),
      addedBy: profile.id,
    },
  })
}

export async function removeFromSchoolBank(
  profile: UserProfile,
  questionId: string,
  schoolId: number,
) {
  if (profile.role !== 'SCHOOL_ADMIN' && profile.role !== 'SUPER_ADMIN') {
    throw new Error('无权限执行此操作')
  }

  return prisma.questionBank.deleteMany({
    where: {
      questionId,
      scopeType: 'SCHOOL',
      scopeId: String(schoolId),
    },
  })
}

export async function addToPublicBank(
  profile: UserProfile,
  questionId: string,
) {
  if (profile.role !== 'SUPER_ADMIN') {
    throw new Error('仅超级管理员可将题目设为公共')
  }

  const question = await prisma.question.findUnique({ where: { id: questionId } })
  if (!question) throw new Error('题目不存在')

  const existing = await prisma.questionBank.findUnique({
    where: {
      questionId_scopeType_scopeId: {
        questionId,
        scopeType: 'PUBLIC',
        scopeId: '',
      },
    },
  })
  if (existing) throw new Error('该题目已在公共题库中')

  return prisma.questionBank.create({
    data: {
      questionId,
      scopeType: 'PUBLIC',
      scopeId: '',
      addedBy: profile.id,
    },
  })
}

export async function removeFromPublicBank(
  profile: UserProfile,
  questionId: string,
) {
  if (profile.role !== 'SUPER_ADMIN') {
    throw new Error('仅超级管理员可从公共题库移除题目')
  }

  return prisma.questionBank.deleteMany({
    where: {
      questionId,
      scopeType: 'PUBLIC',
      scopeId: '',
    },
  })
}

export async function getQuestionBankInfo(questionId: string) {
  const banks = await prisma.questionBank.findMany({
    where: { questionId },
    include: { question: { select: { creatorId: true, schoolId: true } } },
  })

  return {
    isPersonal: banks.some((b) => b.scopeType === 'PERSONAL'),
    schoolIds: banks.filter((b) => b.scopeType === 'SCHOOL').map((b) => Number(b.scopeId)),
    isPublic: banks.some((b) => b.scopeType === 'PUBLIC'),
    banks,
  }
}
