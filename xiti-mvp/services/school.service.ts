import { prisma } from '@/lib/prisma/client'
import { UserProfile } from '@prisma/client'

export async function listSchools(filters: {
  name?: string
  page: number
  pageSize: number
}) {
  const where: Record<string, unknown> = {}
  if (filters.name) {
    where.name = { contains: filters.name, mode: 'insensitive' }
  }

  const [total, schools] = await Promise.all([
    prisma.school.count({ where }),
    prisma.school.findMany({
      where,
      orderBy: { id: 'asc' },
      skip: (filters.page - 1) * filters.pageSize,
      take: filters.pageSize,
    }),
  ])

  return { schools, total }
}

export async function createSchool(data: { name: string; address?: string }) {
  return prisma.school.create({
    data: { name: data.name, address: data.address },
  })
}

export async function updateSchool(id: number, data: { name?: string; address?: string }) {
  const existing = await prisma.school.findUnique({ where: { id } })
  if (!existing) throw new Error('学校不存在')

  return prisma.school.update({
    where: { id },
    data,
  })
}

export async function deleteSchool(profile: UserProfile, id: number, migrateToSchoolId?: number) {
  const existing = await prisma.school.findUnique({ where: { id } })
  if (!existing) throw new Error('学校不存在')

  if (id === migrateToSchoolId) {
    throw new Error('不能将数据迁移到要删除的学校')
  }

  const userCount = await prisma.userProfile.count({ where: { schoolId: id } })
  const questionCount = await prisma.question.count({ where: { schoolId: id } })
  const recordCount = await prisma.answerRecord.count({ where: { schoolId: id } })

  if (userCount + questionCount + recordCount > 0 && !migrateToSchoolId) {
    throw new Error('该学校下存在关联数据，请指定数据迁移目标学校')
  }

  if (migrateToSchoolId) {
    const target = await prisma.school.findUnique({ where: { id: migrateToSchoolId } })
    if (!target) throw new Error('目标迁移学校不存在')

    await prisma.$transaction([
      prisma.userProfile.updateMany({ where: { schoolId: id }, data: { schoolId: migrateToSchoolId } }),
      prisma.question.updateMany({ where: { schoolId: id }, data: { schoolId: migrateToSchoolId } }),
      prisma.paper.updateMany({ where: { schoolId: id }, data: { schoolId: migrateToSchoolId } }),
      prisma.answerRecord.updateMany({ where: { schoolId: id }, data: { schoolId: migrateToSchoolId } }),
      prisma.answerSheetLayout.updateMany({ where: { schoolId: id }, data: { schoolId: migrateToSchoolId } }),
      prisma.appConfig.updateMany({ where: { schoolId: id }, data: { schoolId: migrateToSchoolId } }),
    ])
  }

  await prisma.school.delete({ where: { id } })
  return { deleted: true, migrated: !!migrateToSchoolId }
}

export async function getSchoolStats(id: number) {
  const [userCount, teacherCount, studentCount, questionCount, recordCount] = await Promise.all([
    prisma.userProfile.count({ where: { schoolId: id } }),
    prisma.userProfile.count({ where: { schoolId: id, role: 'TEACHER' } }),
    prisma.userProfile.count({ where: { schoolId: id, role: 'STUDENT' } }),
    prisma.question.count({ where: { schoolId: id } }),
    prisma.answerRecord.count({ where: { schoolId: id } }),
  ])

  return { userCount, teacherCount, studentCount, questionCount, recordCount }
}
