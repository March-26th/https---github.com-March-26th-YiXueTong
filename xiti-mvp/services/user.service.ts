import { prisma } from '@/lib/prisma/client'
import { UserProfile } from '@prisma/client'

function generateManualAuthId(): string {
  return `manual-${Date.now()}-${Math.random().toString(36).substring(2, 10)}`
}

export async function listUsers(
  profile: UserProfile,
  filters: {
    role?: string
    name?: string
    className?: string
    schoolId?: number
    page: number
    pageSize: number
  },
) {
  const where: Record<string, unknown> = {}
  if (profile.role === 'SCHOOL_ADMIN') {
    where.schoolId = profile.schoolId
  }
  if (profile.role === 'SUPER_ADMIN' && filters.schoolId) {
    where.schoolId = filters.schoolId
  }
  if (filters.role) where.role = filters.role
  if (filters.name) where.name = { contains: filters.name, mode: 'insensitive' }
  if (filters.className) where.className = filters.className

  const includeTeacherClasses = filters.role === 'TEACHER'
    ? { teacherClasses: { select: { className: true, subject: true } } }
    : undefined

  const [total, users] = await Promise.all([
    prisma.userProfile.count({ where }),
    prisma.userProfile.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (filters.page - 1) * filters.pageSize,
      take: filters.pageSize,
      ...(includeTeacherClasses ? { include: includeTeacherClasses } : {}),
    }),
  ])

  return { users, total }
}

export async function createUser(
  profile: UserProfile,
  data: {
    role: string
    name: string
    phone?: string
    studentNumber?: string
    className?: string
    schoolId?: number
    enrollmentStatus?: string
  },
) {
  const effectiveSchoolId = profile.role === 'SUPER_ADMIN'
    ? (data.schoolId ?? profile.schoolId)
    : profile.schoolId

  const user = await prisma.userProfile.create({
    data: {
      authUserId: generateManualAuthId(),
      role: data.role as never,
      name: data.name,
      phone: data.phone,
      studentNumber: data.studentNumber,
      className: data.className,
      schoolId: effectiveSchoolId,
      ...(data.enrollmentStatus ? { enrollmentStatus: data.enrollmentStatus as never } : {}),
    },
  })

  return user
}

export async function updateUser(
  profile: UserProfile,
  id: string,
  data: {
    name?: string
    phone?: string
    studentNumber?: string
    className?: string
    disabled?: boolean
  },
) {
  const existing = await prisma.userProfile.findUnique({ where: { id } })
  if (!existing) throw new Error('用户不存在')

  if (profile.role === 'SCHOOL_ADMIN' && existing.schoolId !== profile.schoolId) {
    throw new Error('无权限执行此操作')
  }

  const user = await prisma.userProfile.update({
    where: { id },
    data,
  })

  return user
}

export async function deleteUser(profile: UserProfile, id: string) {
  const existing = await prisma.userProfile.findUnique({ where: { id } })
  if (!existing) throw new Error('用户不存在')

  if (profile.role === 'SCHOOL_ADMIN' && existing.schoolId !== profile.schoolId) {
    throw new Error('无权限执行此操作')
  }

  await prisma.userProfile.delete({ where: { id } })
}

export async function batchImportUsers(
  profile: UserProfile,
  users: Array<{
    name: string
    role: string
    studentNumber?: string
    className?: string
    phone?: string
  }>,
  overrideSchoolId?: number,
) {
  const schoolId = profile.role === 'SUPER_ADMIN' && overrideSchoolId
    ? overrideSchoolId
    : profile.schoolId
  const results = { created: 0, skipped: 0, errors: [] as string[] }

  for (const user of users) {
    try {
      if (user.studentNumber) {
        const existing = await prisma.userProfile.findFirst({
          where: { schoolId, studentNumber: user.studentNumber },
        })
        if (existing) {
          results.skipped++
          continue
        }
      }

      await prisma.userProfile.create({
        data: {
          authUserId: generateManualAuthId(),
          role: user.role as never,
          name: user.name,
          studentNumber: user.studentNumber,
          className: user.className,
          phone: user.phone,
          schoolId,
        },
      })
      results.created++
    } catch (err) {
      const identifier = user.studentNumber ? `${user.name}(${user.studentNumber})` : user.name
      results.errors.push(`${identifier}: ${err instanceof Error ? err.message : '导入失败'}`)
    }
  }

  return results
}

export async function getClassNames(profile: UserProfile) {
  const where = profile.role === 'SCHOOL_ADMIN'
    ? { schoolId: profile.schoolId, role: 'STUDENT' as const }
    : { role: 'STUDENT' as const }

  const classes = await prisma.userProfile.findMany({
    where,
    select: { className: true },
    distinct: ['className'],
  })

  return classes.map((c) => c.className).filter(Boolean) as string[]
}
