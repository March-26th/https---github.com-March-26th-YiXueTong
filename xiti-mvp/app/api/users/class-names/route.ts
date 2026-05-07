import { NextRequest } from 'next/server'
import { checkPermission } from '@/lib/auth/rbac'
import { apiResponse } from '@/lib/api/response'
import { ErrorCode } from '@/lib/api/errors'
import * as userService from '@/services/user.service'

export async function GET(req: NextRequest) {
  try {
    const result = await checkPermission(req, 'user:read')
    if (!result.authorized) return result.response
    const { profile } = result

    const classNames = await userService.getClassNames(profile)
    return apiResponse.success(classNames)
  } catch (err) {
    console.error('[ClassNames GET] 异常:', err)
    return apiResponse.error(
      err instanceof Error ? err.message : '服务器内部错误',
      500,
      ErrorCode.INTERNAL_ERROR,
    )
  }
}
