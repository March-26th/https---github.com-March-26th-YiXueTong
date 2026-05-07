import { NextRequest } from 'next/server'
import { checkPermission } from '@/lib/auth/rbac'
import { z } from 'zod'
import { apiResponse } from '@/lib/api/response'
import { ErrorCode } from '@/lib/api/errors'
import * as paperService from '@/services/paper.service'

const PaperUpdateSchema = z.object({
  title: z.string().min(1).optional(),
  questionScores: z.array(z.object({
    questionId: z.string(),
    score: z.number().min(0),
  })).optional(),
})

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const result = await checkPermission(req, 'paper:delete')
    if (!result.authorized) return result.response
    const { profile } = result

    const { id: paperId } = await params
    const force = req.nextUrl.searchParams.get('force') === 'true'

    await paperService.deletePaper(profile, paperId, force)
    return apiResponse.deleted()
  } catch (err) {
    console.error('[Paper DELETE] 异常:', err)
    if (err instanceof Error && err.message.includes('成绩记录')) {
      return apiResponse.error(err.message, 409, ErrorCode.CONFLICT)
    }
    if (err instanceof Error && err.message.includes('只能')) {
      return apiResponse.error(err.message, 403, ErrorCode.FORBIDDEN)
    }
    return apiResponse.error(
      err instanceof Error ? err.message : '服务器内部错误',
      500,
      ErrorCode.INTERNAL_ERROR,
    )
  }
}

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const result = await checkPermission(req, 'paper:update')
    if (!result.authorized) return result.response
    const { profile } = result

    const { id: paperId } = await params
    const body = await req.json()
    const parsed = PaperUpdateSchema.safeParse(body)
    if (!parsed.success) {
      return apiResponse.error('参数校验失败', 400, ErrorCode.VALIDATION_ERROR, parsed.error.flatten())
    }

    const updated = await paperService.updatePaper(profile, paperId, parsed.data)
    return apiResponse.success(updated)
  } catch (err) {
    console.error('[Paper PUT] 异常:', err)
    if (err instanceof Error && err.message.includes('只能')) {
      return apiResponse.error(err.message, 403, ErrorCode.FORBIDDEN)
    }
    return apiResponse.error(
      err instanceof Error ? err.message : '服务器内部错误',
      500,
      ErrorCode.INTERNAL_ERROR,
    )
  }
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const result = await checkPermission(req, 'paper:create')
    if (!result.authorized) return result.response
    const { profile } = result

    const { id: paperId } = await params
    const body = await req.json()
    const action = body.action as string

    if (action === 'duplicate') {
      const newPaper = await paperService.duplicatePaper(profile, paperId)
      return apiResponse.created(newPaper)
    }

    return apiResponse.error('未知的 action 参数', 400, ErrorCode.VALIDATION_ERROR)
  } catch (err) {
    console.error('[Paper POST] 异常:', err)
    if (err instanceof Error && err.message.includes('只能')) {
      return apiResponse.error(err.message, 403, ErrorCode.FORBIDDEN)
    }
    return apiResponse.error(
      err instanceof Error ? err.message : '服务器内部错误',
      500,
      ErrorCode.INTERNAL_ERROR,
    )
  }
}
