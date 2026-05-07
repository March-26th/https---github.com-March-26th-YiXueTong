import { NextRequest } from 'next/server'
import { checkPermission } from '@/lib/auth/rbac'
import { apiResponse } from '@/lib/api/response'
import { ErrorCode } from '@/lib/api/errors'
import * as recordService from '@/services/answer-record.service'

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const result = await checkPermission(req, 'record:read')
    if (!result.authorized) return result.response
    const { profile } = result

    const { id } = await params
    const detailId = Number(id)
    if (isNaN(detailId)) {
      return apiResponse.error('无效的明细 ID', 400, ErrorCode.VALIDATION_ERROR)
    }

    const updated = await recordService.toggleMastered(profile, detailId)
    return apiResponse.success(updated)
  } catch (err) {
    console.error('[WrongBook Master PATCH] 异常:', err)
    return apiResponse.error(
      err instanceof Error ? err.message : '服务器内部错误',
      500,
      ErrorCode.INTERNAL_ERROR,
    )
  }
}
