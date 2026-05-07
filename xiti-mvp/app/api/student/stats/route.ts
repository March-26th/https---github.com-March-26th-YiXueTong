import { NextRequest } from 'next/server'
import { checkPermission } from '@/lib/auth/rbac'
import { apiResponse } from '@/lib/api/response'
import { ErrorCode } from '@/lib/api/errors'
import * as recordService from '@/services/answer-record.service'

export async function GET(req: NextRequest) {
  try {
    const result = await checkPermission(req, 'record:read')
    if (!result.authorized) return result.response
    const { profile } = result

    const stats = await recordService.getStudentDashboardStats(profile)
    return apiResponse.success(stats)
  } catch (err) {
    console.error('[StudentStats GET] 异常:', err)
    return apiResponse.error(
      err instanceof Error ? err.message : '服务器内部错误',
      500,
      ErrorCode.INTERNAL_ERROR,
    )
  }
}
