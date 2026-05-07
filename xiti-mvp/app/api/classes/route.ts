import { NextRequest } from 'next/server'
import { checkPermission } from '@/lib/auth/rbac'
import { z } from 'zod'
import { apiResponse } from '@/lib/api/response'
import { ErrorCode } from '@/lib/api/errors'
import * as classService from '@/services/class.service'

export async function GET(req: NextRequest) {
  try {
    const result = await checkPermission(req, 'user:read')
    if (!result.authorized) return result.response
    const { profile } = result

    const classes = await classService.listClasses(profile)
    return apiResponse.success(classes)
  } catch (err) {
    console.error('[Classes GET] 异常:', err)
    return apiResponse.error(
      err instanceof Error ? err.message : '服务器内部错误',
      500,
      ErrorCode.INTERNAL_ERROR,
    )
  }
}

const CreateClassSchema = z.object({
  name: z.string().min(1, '班级名称不能为空'),
})

export async function POST(req: NextRequest) {
  try {
    const result = await checkPermission(req, 'user:create')
    if (!result.authorized) return result.response
    const { profile } = result

    const body = await req.json()
    const parsed = CreateClassSchema.safeParse(body)
    if (!parsed.success) {
      return apiResponse.error('参数校验失败', 400, ErrorCode.VALIDATION_ERROR, parsed.error.flatten())
    }

    const cls = await classService.createClass(profile, parsed.data.name)
    return apiResponse.created(cls)
  } catch (err) {
    console.error('[Classes POST] 异常:', err)
    if (err instanceof Error && err.message.includes('已存在')) {
      return apiResponse.error(err.message, 409, ErrorCode.CONFLICT)
    }
    return apiResponse.error(
      err instanceof Error ? err.message : '服务器内部错误',
      500,
      ErrorCode.INTERNAL_ERROR,
    )
  }
}
