import { NextRequest } from 'next/server'
import { checkPermission } from '@/lib/auth/rbac'
import { apiResponse } from '@/lib/api/response'
import { ErrorCode } from '@/lib/api/errors'
import * as userService from '@/services/user.service'

const VALID_ROLES = ['STUDENT', 'TEACHER', 'SCHOOL_ADMIN']

export async function POST(req: NextRequest) {
  try {
    const result = await checkPermission(req, 'user:create')
    if (!result.authorized) return result.response
    const { profile } = result

    const formData = await req.formData()
    const file = formData.get('file') as File | null
    const schoolIdStr = formData.get('schoolId') as string | null
    const defaultRole = (formData.get('role') as string) || 'STUDENT'
    const overrideSchoolId = schoolIdStr ? Number(schoolIdStr) : undefined
    if (!file) {
      return apiResponse.error('请上传 CSV 文件', 400, ErrorCode.VALIDATION_ERROR)
    }

    if (!VALID_ROLES.includes(defaultRole)) {
      return apiResponse.error('无效的角色类型', 400, ErrorCode.VALIDATION_ERROR)
    }

    const text = await file.text()
    const lines = text.split('\n').filter((line) => line.trim())
    if (lines.length < 2) {
      return apiResponse.error('CSV 文件至少需要包含表头和一行数据', 400, ErrorCode.VALIDATION_ERROR)
    }

    const header = lines[0].split(',').map((h) => h.trim().replace(/^"|"$/g, ''))
    const nameIdx = header.indexOf('姓名')
    if (nameIdx === -1) {
      return apiResponse.error('CSV 表头必须包含"姓名"列', 400, ErrorCode.VALIDATION_ERROR)
    }

    const numberIdx = header.indexOf('学号')
    const classIdx = header.indexOf('班级')
    const phoneIdx = header.indexOf('电话')
    const roleIdx = header.indexOf('角色')

    const users: Array<{ name: string; role: string; studentNumber?: string; className?: string; phone?: string }> = []
    for (let i = 1; i < lines.length; i++) {
      const cols = lines[i].split(',').map((c) => c.trim().replace(/^"|"$/g, ''))
      const name = cols[nameIdx]
      if (!name) continue

      let role = defaultRole
      if (roleIdx !== -1 && cols[roleIdx]) {
        const roleMap: Record<string, string> = {
          '学生': 'STUDENT',
          '教师': 'TEACHER',
          '老师': 'TEACHER',
          '学校管理员': 'SCHOOL_ADMIN',
          '校管': 'SCHOOL_ADMIN',
          'STUDENT': 'STUDENT',
          'TEACHER': 'TEACHER',
          'SCHOOL_ADMIN': 'SCHOOL_ADMIN',
        }
        const mapped = roleMap[cols[roleIdx]]
        if (mapped) role = mapped
      }

      const studentNumber = numberIdx !== -1 ? cols[numberIdx] : undefined
      const isStudentLike = role === 'STUDENT'

      users.push({
        name,
        role,
        studentNumber: isStudentLike && studentNumber ? studentNumber : undefined,
        className: classIdx !== -1 ? cols[classIdx] : undefined,
        phone: phoneIdx !== -1 ? cols[phoneIdx] : undefined,
      })
    }

    if (users.length === 0) {
      return apiResponse.error('CSV 文件中没有有效的用户数据', 400, ErrorCode.VALIDATION_ERROR)
    }

    const importResult = await userService.batchImportUsers(profile, users, overrideSchoolId)
    return apiResponse.success(importResult)
  } catch (err) {
    console.error('[Users Import POST] 异常:', err)
    return apiResponse.error(
      err instanceof Error ? err.message : '服务器内部错误',
      500,
      ErrorCode.INTERNAL_ERROR,
    )
  }
}
