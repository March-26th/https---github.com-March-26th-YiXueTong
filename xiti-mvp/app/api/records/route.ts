import { NextRequest } from 'next/server'
import { checkPermission } from '@/lib/auth/rbac'
import { z } from 'zod'
import { apiResponse } from '@/lib/api/response'
import { ErrorCode } from '@/lib/api/errors'
import * as recordService from '@/services/answer-record.service'

const BatchDeleteSchema = z.object({
  ids: z.array(z.string()).min(1),
})

const BatchFinalizeSchema = z.object({
  ids: z.array(z.string()).min(1),
})

export async function GET(req: NextRequest) {
  try {
    const result = await checkPermission(req, 'record:read')
    if (!result.authorized) return result.response
    const { profile } = result

    const { searchParams } = req.nextUrl
    const page = Number(searchParams.get('page') ?? '1')
    const pageSize = Number(searchParams.get('pageSize') ?? '20')

    const filters = {
      studentName: searchParams.get('studentName') ?? undefined,
      paperTitle: searchParams.get('paperTitle') ?? undefined,
      scoreStatus: searchParams.get('scoreStatus') ?? undefined,
      dateFrom: searchParams.get('dateFrom') ?? undefined,
      dateTo: searchParams.get('dateTo') ?? undefined,
      className: searchParams.get('className') ?? undefined,
      subject: searchParams.get('subject') ?? undefined,
    }

    const { records, total } = await recordService.listRecords(profile, page, pageSize, filters)
    return apiResponse.success(records, { page, pageSize, total })
  } catch (err) {
    console.error('[Records GET] 异常:', err)
    return apiResponse.error(
      err instanceof Error ? err.message : '服务器内部错误',
      500,
      ErrorCode.INTERNAL_ERROR,
    )
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const result = await checkPermission(req, 'record:delete')
    if (!result.authorized) return result.response
    const { profile } = result

    const body = await req.json()
    const parsed = BatchDeleteSchema.safeParse(body)
    if (!parsed.success) {
      return apiResponse.error('参数校验失败', 400, ErrorCode.VALIDATION_ERROR, parsed.error.flatten())
    }

    const count = await recordService.batchDeleteRecords(profile, parsed.data.ids)
    return apiResponse.success({ deleted: count })
  } catch (err) {
    console.error('[Records DELETE] 异常:', err)
    return apiResponse.error(
      err instanceof Error ? err.message : '服务器内部错误',
      500,
      ErrorCode.INTERNAL_ERROR,
    )
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const result = await checkPermission(req, 'record:update')
    if (!result.authorized) return result.response
    const { profile } = result

    const body = await req.json()
    const parsed = BatchFinalizeSchema.safeParse(body)
    if (!parsed.success) {
      return apiResponse.error('参数校验失败', 400, ErrorCode.VALIDATION_ERROR, parsed.error.flatten())
    }

    const count = await recordService.batchFinalizeRecords(profile, parsed.data.ids)
    return apiResponse.success({ updated: count })
  } catch (err) {
    console.error('[Records PATCH] 异常:', err)
    return apiResponse.error(
      err instanceof Error ? err.message : '服务器内部错误',
      500,
      ErrorCode.INTERNAL_ERROR,
    )
  }
}
