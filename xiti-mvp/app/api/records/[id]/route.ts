import { NextRequest } from 'next/server'
import { checkPermission } from '@/lib/auth/rbac'
import { z } from 'zod'
import { apiResponse } from '@/lib/api/response'
import { ErrorCode } from '@/lib/api/errors'
import * as recordService from '@/services/answer-record.service'

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const result = await checkPermission(req, 'record:delete')
    if (!result.authorized) return result.response
    const { profile } = result

    const { id } = await params
    await recordService.deleteRecord(profile, id)
    return apiResponse.deleted()
  } catch (err) {
    console.error('[Record DELETE] 异常:', err)
    return apiResponse.error('记录不存在或删除失败', 404, ErrorCode.NOT_FOUND)
  }
}

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const result = await checkPermission(req, 'record:read')
    if (!result.authorized) return result.response
    const { profile } = result

    const { id } = await params
    const res = await recordService.getRecordDetail(profile, id)
    if (!res) return apiResponse.error('记录不存在', 404, ErrorCode.NOT_FOUND)

    return apiResponse.success(res)
  } catch (err) {
    console.error('[Record GET] 异常:', err)
    return apiResponse.error(
      err instanceof Error ? err.message : '服务器内部错误',
      500,
      ErrorCode.INTERNAL_ERROR,
    )
  }
}

const UpdateDetailSchema = z.object({
  detailId: z.number().int(),
  score: z.number().min(0).optional(),
  aiComment: z.string().optional(),
})

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const result = await checkPermission(req, 'record:update')
    if (!result.authorized) return result.response
    const { profile } = result

    const { id } = await params
    const body = await req.json()
    const parsed = UpdateDetailSchema.safeParse(body)
    if (!parsed.success) {
      return apiResponse.error('参数校验失败', 400, ErrorCode.VALIDATION_ERROR, parsed.error.flatten())
    }

    const updated = await recordService.updateAnswerDetail(
      profile, id, parsed.data.detailId,
      { score: parsed.data.score, aiComment: parsed.data.aiComment },
    )
    return apiResponse.success(updated)
  } catch (err) {
    console.error('[Record PUT] 异常:', err)
    if (err instanceof Error && err.message.includes('无权限')) {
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
    const result = await checkPermission(req, 'record:update')
    if (!result.authorized) return result.response
    const { profile } = result

    const { id } = await params
    const body = await req.json()
    const action = body.action as string

    if (action === 'finalize') {
      await recordService.finalizeRecord(profile, id)
      return apiResponse.success({ finalized: true })
    }

    if (action === 'regrade') {
      const detailId = body.detailId as number
      if (!detailId) {
        return apiResponse.error('缺少 detailId 参数', 400, ErrorCode.VALIDATION_ERROR)
      }
      const updated = await recordService.regradeAnswerDetail(profile, id, detailId)
      return apiResponse.success(updated)
    }

    return apiResponse.error('未知的 action 参数', 400, ErrorCode.VALIDATION_ERROR)
  } catch (err) {
    console.error('[Record POST] 异常:', err)
    if (err instanceof Error && (err.message.includes('无权限') || err.message.includes('只能'))) {
      return apiResponse.error(err.message, 403, ErrorCode.FORBIDDEN)
    }
    return apiResponse.error(
      err instanceof Error ? err.message : '服务器内部错误',
      500,
      ErrorCode.INTERNAL_ERROR,
    )
  }
}
