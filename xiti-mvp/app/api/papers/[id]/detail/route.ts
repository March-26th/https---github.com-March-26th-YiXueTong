import { NextRequest } from 'next/server'
import { checkPermission } from '@/lib/auth/rbac'
import { apiResponse } from '@/lib/api/response'
import { ErrorCode } from '@/lib/api/errors'
import * as paperService from '@/services/paper.service'

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const result = await checkPermission(req, 'paper:read')
    if (!result.authorized) return result.response
    const { profile } = result

    const { id } = await params
    const paper = await paperService.getPaperDetail(profile, id)
    if (!paper) return apiResponse.error('试卷不存在', 404, ErrorCode.NOT_FOUND)

    return apiResponse.success(paper)
  } catch (err) {
    console.error('[Paper Detail GET] 异常:', err)
    return apiResponse.error(
      err instanceof Error ? err.message : '服务器内部错误',
      500,
      ErrorCode.INTERNAL_ERROR,
    )
  }
}
