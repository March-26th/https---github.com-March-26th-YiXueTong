import { prisma } from '@/lib/prisma/client'
import { UserProfile, EnrollmentStatus } from '@prisma/client'

export async function listClasses(profile: UserProfile) {
  const where = profile.role === 'SUPER_ADMIN'
    ? {}
    : { schoolId: profile.schoolId }

  const classes = await prisma.class.findMany({
    where,
    include: {
      headTeacher: { select: { id: true, name: true } },
    },
    orderBy: { name: 'asc' },
  })

  const result = await Promise.all(
    classes.map(async (c) => {
      const [studentCount, teacherCount] = await Promise.all([
        prisma.userProfile.count({
          where: { schoolId: c.schoolId, role: 'STUDENT', className: c.name, enrollmentStatus: 'STUDYING' },
        }),
        prisma.teacherClass.count({ where: { className: c.name } }),
      ])
      return {
        id: c.id,
        schoolId: c.schoolId,
        name: c.name,
        headTeacherId: c.headTeacherId,
        headTeacherName: c.headTeacher?.name ?? null,
        studentCount,
        teacherCount,
      }
    }),
  )

  return result
}

export async function getClassDetail(profile: UserProfile, classId: number) {
  const cls = await prisma.class.findUnique({
    where: { id: classId },
    include: {
      headTeacher: { select: { id: true, name: true } },
    },
  })

  if (!cls) return null

  if (profile.role === 'SCHOOL_ADMIN' && cls.schoolId !== profile.schoolId) {
    return null
  }

  const [students, teacherClasses] = await Promise.all([
    prisma.userProfile.findMany({
      where: { schoolId: cls.schoolId, role: 'STUDENT', className: cls.name },
      select: {
        id: true, name: true, studentNumber: true, phone: true,
        disabled: true, enrollmentStatus: true, createdAt: true,
      },
      orderBy: { studentNumber: 'asc' },
    }),
    prisma.teacherClass.findMany({
      where: { className: cls.name },
      include: { teacher: { select: { id: true, name: true } } },
    }),
  ])

  return {
    id: cls.id,
    schoolId: cls.schoolId,
    name: cls.name,
    headTeacherId: cls.headTeacherId,
    headTeacherName: cls.headTeacher?.name ?? null,
    students,
    teachers: teacherClasses.map((tc) => ({
      teacherId: tc.teacherId,
      teacherName: tc.teacher.name,
      subject: tc.subject,
    })),
  }
}

export async function createClass(profile: UserProfile, name: string) {
  const schoolId = profile.schoolId

  const existing = await prisma.class.findUnique({
    where: { schoolId_name: { schoolId, name } },
  })
  if (existing) throw new Error('该班级已存在')

  return prisma.class.create({
    data: { schoolId, name },
  })
}

export async function updateClass(
  profile: UserProfile,
  classId: number,
  data: { name?: string; headTeacherId?: string | null },
) {
  const cls = await prisma.class.findUnique({ where: { id: classId } })
  if (!cls) throw new Error('班级不存在')
  if (profile.role === 'SCHOOL_ADMIN' && cls.schoolId !== profile.schoolId) {
    throw new Error('无权限执行此操作')
  }

  const updateData: Record<string, unknown> = {}
  if (data.name !== undefined) updateData.name = data.name
  if (data.headTeacherId !== undefined) updateData.headTeacherId = data.headTeacherId

  return prisma.class.update({ where: { id: classId }, data: updateData })
}

export async function deleteClass(profile: UserProfile, classId: number) {
  const cls = await prisma.class.findUnique({ where: { id: classId } })
  if (!cls) throw new Error('班级不存在')
  if (profile.role === 'SCHOOL_ADMIN' && cls.schoolId !== profile.schoolId) {
    throw new Error('无权限执行此操作')
  }

  const studentCount = await prisma.userProfile.count({
    where: { schoolId: cls.schoolId, role: 'STUDENT', className: cls.name },
  })
  if (studentCount > 0) {
    await prisma.userProfile.updateMany({
      where: { schoolId: cls.schoolId, role: 'STUDENT', className: cls.name },
      data: { className: null },
    })
  }

  return prisma.class.delete({ where: { id: classId } })
}

export async function updateStudentEnrollmentStatus(
  profile: UserProfile,
  studentId: string,
  status: EnrollmentStatus,
) {
  const student = await prisma.userProfile.findUnique({ where: { id: studentId } })
  if (!student) throw new Error('学生不存在')
  if (profile.role === 'SCHOOL_ADMIN' && student.schoolId !== profile.schoolId) {
    throw new Error('无权限执行此操作')
  }

  const data: Record<string, unknown> = { enrollmentStatus: status }
  if (status !== 'STUDYING') {
    data.disabled = true
  }

  return prisma.userProfile.update({ where: { id: studentId }, data })
}

export async function transferStudent(
  profile: UserProfile,
  studentId: string,
  targetClassName: string,
) {
  const student = await prisma.userProfile.findUnique({ where: { id: studentId } })
  if (!student) throw new Error('学生不存在')
  if (profile.role === 'SCHOOL_ADMIN' && student.schoolId !== profile.schoolId) {
    throw new Error('无权限执行此操作')
  }

  return prisma.userProfile.update({
    where: { id: studentId },
    data: { className: targetClassName },
  })
}

export async function removeStudentFromClass(profile: UserProfile, studentId: string) {
  const student = await prisma.userProfile.findUnique({ where: { id: studentId } })
  if (!student) throw new Error('学生不存在')
  if (profile.role === 'SCHOOL_ADMIN' && student.schoolId !== profile.schoolId) {
    throw new Error('无权限执行此操作')
  }

  return prisma.userProfile.update({
    where: { id: studentId },
    data: { className: null },
  })
}

export async function getSchoolTeachers(profile: UserProfile) {
  const where = profile.role === 'SUPER_ADMIN'
    ? { role: 'TEACHER' as const }
    : { schoolId: profile.schoolId, role: 'TEACHER' as const }

  return prisma.userProfile.findMany({
    where,
    select: { id: true, name: true },
    orderBy: { name: 'asc' },
  })
}

export async function addTeacherToClass(
  profile: UserProfile,
  className: string,
  teacherId: string,
  subject: string,
) {
  const existing = await prisma.teacherClass.findUnique({
    where: {
      teacherId_className_subject: {
        teacherId, className, subject: subject as never,
      },
    },
  })
  if (existing) throw new Error('该教师已在此班级任教该学科')

  return prisma.teacherClass.create({
    data: { teacherId, className, subject: subject as never },
  })
}

export async function removeTeacherFromClass(teacherClassId: number) {
  return prisma.teacherClass.delete({ where: { id: teacherClassId } })
}
