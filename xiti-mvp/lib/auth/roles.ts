import { Role } from '@prisma/client'

export const ROLE_LABELS: Record<Role, string> = {
  TEACHER: '教师',
  STUDENT: '学生',
  SCHOOL_ADMIN: '学校管理员',
  SUPER_ADMIN: '超级管理员',
}

export const ROLE_PRIORITY: Role[] = ['TEACHER', 'STUDENT', 'SCHOOL_ADMIN', 'SUPER_ADMIN']
