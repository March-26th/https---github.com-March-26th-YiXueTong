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

    const { searchParams } = req.nextUrl
    const subject = searchParams.get('subject')
    const knowledgePointId = searchParams.get('knowledgePointId')
    const mastered = searchParams.get('mastered')
    const page = Number(searchParams.get('page') ?? '1')
    const pageSize = Number(searchParams.get('pageSize') ?? '20')

    const { wrongItems, total } = await recordService.listWrongBook(profile, {
      subject: subject ?? undefined,
      knowledgePointId: knowledgePointId ? Number(knowledgePointId) : undefined,
      mastered: mastered === 'true' ? true : mastered === 'false' ? false : undefined,
      page,
      pageSize,
    })
    return apiResponse.success(wrongItems, { page, pageSize, total })
  } catch (err) {
    console.error('[WrongBook GET] 异常:', err)
    return apiResponse.error(
      err instanceof Error ? err.message : '服务器内部错误',
      500,
      ErrorCode.INTERNAL_ERROR,
    )
  }
}
