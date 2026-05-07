import { NextRequest } from 'next/server'
import { checkPermission } from '@/lib/auth/rbac'
import { apiResponse } from '@/lib/api/response'
import { ErrorCode } from '@/lib/api/errors'
import * as paperService from '@/services/paper.service'

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const result = await checkPermission(req, 'paper:update')
    if (!result.authorized) return result.response
    const { profile } = result

    const { id: paperId } = await params

    let options: Parameters<typeof paperService.publishPaper>[2] = {}
    try {
      const body = await req.json()
      if (body?.subjectiveHeights && typeof body.subjectiveHeights === 'object') {
        options.subjectiveHeights = body.subjectiveHeights
      }
      if (body?.questionTitleHeights && typeof body.questionTitleHeights === 'object') {
        options.questionTitleHeights = body.questionTitleHeights
      }
      if (body?.measuredSubjectiveRegions && typeof body.measuredSubjectiveRegions === 'object') {
        options.measuredSubjectiveRegions = body.measuredSubjectiveRegions
      }
      if (body?.measuredChoiceRegions && typeof body.measuredChoiceRegions === 'object') {
        options.measuredChoiceRegions = body.measuredChoiceRegions
      }
      if (body?.measuredFillBlankRegions && typeof body.measuredFillBlankRegions === 'object') {
        options.measuredFillBlankRegions = body.measuredFillBlankRegions
      }
      if (body?.measuredStudentInfo && typeof body.measuredStudentInfo === 'object') {
        options.measuredStudentInfo = body.measuredStudentInfo
      }
    } catch {
      // 无 body 时使用默认
    }

    const res = await paperService.publishPaper(profile, paperId, options)
    return apiResponse.success(res)
  } catch (err) {
    console.error('[publish] 发布失败:', err)
    if (err instanceof Error && (err.message.includes('不存在') || err.message.includes('无权限'))) {
      return apiResponse.error(err.message, err.message.includes('不存在') ? 404 : 403, err.message.includes('不存在') ? ErrorCode.NOT_FOUND : ErrorCode.FORBIDDEN)
    }
    return apiResponse.error(
      err instanceof Error ? err.message : '服务器内部错误',
      500,
      ErrorCode.INTERNAL_ERROR,
    )
  }
}
