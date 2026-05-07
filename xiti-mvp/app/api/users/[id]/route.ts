import { NextRequest } from 'next/server'
import { checkPermission } from '@/lib/auth/rbac'
import { z } from 'zod'
import { apiResponse } from '@/lib/api/response'
import { ErrorCode } from '@/lib/api/errors'
import * as userService from '@/services/user.service'

const UserUpdateSchema = z.object({
  name: z.string().min(1).optional(),
  phone: z.string().optional(),
  studentNumber: z.string().optional(),
  className: z.string().optional(),
  disabled: z.boolean().optional(),
})

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const result = await checkPermission(req, 'user:update')
    if (!result.authorized) return result.response
    const { profile } = result

    const { id } = await params
    const body = await req.json()
    const parsed = UserUpdateSchema.safeParse(body)
    if (!parsed.success) {
      return apiResponse.error('参数校验失败', 400, ErrorCode.VALIDATION_ERROR, parsed.error.flatten())
    }

    const user = await userService.updateUser(profile, id, parsed.data)
    return apiResponse.success(user)
  } catch (err) {
    console.error('[User PUT] 异常:', err)
    if (err instanceof Error && (err.message.includes('无权限') || err.message.includes('不存在'))) {
      return apiResponse.error(err.message, err.message.includes('不存在') ? 404 : 403, err.message.includes('不存在') ? ErrorCode.NOT_FOUND : ErrorCode.FORBIDDEN)
    }
    return apiResponse.error(
      err instanceof Error ? err.message : '服务器内部错误',
      500,
      ErrorCode.INTERNAL_ERROR,
    )
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const result = await checkPermission(req, 'user:delete')
    if (!result.authorized) return result.response
    const { profile } = result

    const { id } = await params
    await userService.deleteUser(profile, id)
    return apiResponse.deleted()
  } catch (err) {
    console.error('[User DELETE] 异常:', err)
    if (err instanceof Error && (err.message.includes('无权限') || err.message.includes('不存在'))) {
      return apiResponse.error(err.message, err.message.includes('不存在') ? 404 : 403, err.message.includes('不存在') ? ErrorCode.NOT_FOUND : ErrorCode.FORBIDDEN)
    }
    return apiResponse.error(
      err instanceof Error ? err.message : '服务器内部错误',
      500,
      ErrorCode.INTERNAL_ERROR,
    )
  }
}
