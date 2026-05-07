import { NextRequest } from 'next/server'
import { checkPermission } from '@/lib/auth/rbac'
import { z } from 'zod'
import { apiResponse } from '@/lib/api/response'
import { ErrorCode } from '@/lib/api/errors'
import * as userService from '@/services/user.service'

export async function GET(req: NextRequest) {
  try {
    const result = await checkPermission(req, 'user:read')
    if (!result.authorized) return result.response
    const { profile } = result

    const { searchParams } = req.nextUrl
    const role = searchParams.get('role')
    const name = searchParams.get('name')
    const className = searchParams.get('className')
    const schoolIdStr = searchParams.get('schoolId')
    const schoolId = schoolIdStr ? Number(schoolIdStr) : undefined
    const page = Number(searchParams.get('page') ?? '1')
    const pageSize = Number(searchParams.get('pageSize') ?? '20')

    const { users, total } = await userService.listUsers(profile, {
      role: role ?? undefined,
      name: name ?? undefined,
      className: className ?? undefined,
      schoolId,
      page,
      pageSize,
    })

    return apiResponse.success(users, { page, pageSize, total })
  } catch (err) {
    console.error('[Users GET] 异常:', err)
    return apiResponse.error(
      err instanceof Error ? err.message : '服务器内部错误',
      500,
      ErrorCode.INTERNAL_ERROR,
    )
  }
}

const UserCreateSchema = z.object({
  role: z.string(),
  name: z.string().min(1),
  phone: z.string().optional(),
  studentNumber: z.string().optional(),
  className: z.string().optional(),
  schoolId: z.number().int().optional(),
})

export async function POST(req: NextRequest) {
  try {
    const result = await checkPermission(req, 'user:create')
    if (!result.authorized) return result.response
    const { profile } = result

    const body = await req.json()
    const parsed = UserCreateSchema.safeParse(body)
    if (!parsed.success) {
      return apiResponse.error('参数校验失败', 400, ErrorCode.VALIDATION_ERROR, parsed.error.flatten())
    }

    const user = await userService.createUser(profile, parsed.data)
    return apiResponse.created(user)
  } catch (err) {
    console.error('[Users POST] 异常:', err)
    if (err instanceof Error && err.message.includes('Unique')) {
      return apiResponse.error('学号已存在', 409, ErrorCode.CONFLICT)
    }
    return apiResponse.error(
      err instanceof Error ? err.message : '服务器内部错误',
      500,
      ErrorCode.INTERNAL_ERROR,
    )
  }
}
