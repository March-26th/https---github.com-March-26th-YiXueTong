import { NextRequest } from 'next/server'
import { checkPermission } from '@/lib/auth/rbac'
import { z } from 'zod'
import { apiResponse } from '@/lib/api/response'
import { ErrorCode } from '@/lib/api/errors'
import * as paperService from '@/services/paper.service'

const PaperCreateSchema = z.object({
  title: z.string().min(1),
  subject: z.string(),
  questions: z.array(
    z.object({
      questionId: z.string(),
      score: z.number().int().min(0),
      isObjective: z.boolean(),
    }),
  ).min(1),
})

const BatchDeleteSchema = z.object({
  ids: z.array(z.string()).min(1),
  force: z.boolean().optional(),
})

export async function GET(req: NextRequest) {
  try {
    const result = await checkPermission(req, 'paper:read')
    if (!result.authorized) return result.response
    const { profile } = result

    const { searchParams } = req.nextUrl
    const page = Number(searchParams.get('page') ?? '1')
    const pageSize = Number(searchParams.get('pageSize') ?? '20')

    const { papers, total } = await paperService.listPapers(profile, page, pageSize)
    return apiResponse.success(papers, { page, pageSize, total })
  } catch (err) {
    console.error('[Papers GET] 异常:', err)
    return apiResponse.error(
      err instanceof Error ? err.message : '服务器内部错误',
      500,
      ErrorCode.INTERNAL_ERROR,
    )
  }
}

export async function POST(req: NextRequest) {
  try {
    const result = await checkPermission(req, 'paper:create')
    if (!result.authorized) return result.response
    const { profile } = result

    const body = await req.json()
    const parsed = PaperCreateSchema.safeParse(body)
    if (!parsed.success) {
      return apiResponse.error('参数校验失败', 400, ErrorCode.VALIDATION_ERROR, parsed.error.flatten())
    }

    const paper = await paperService.createPaper(profile, parsed.data)
    return apiResponse.created(paper)
  } catch (err) {
    console.error('[Papers POST] 异常:', err)
    return apiResponse.error(
      err instanceof Error ? err.message : '服务器内部错误',
      500,
      ErrorCode.INTERNAL_ERROR,
    )
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const result = await checkPermission(req, 'paper:delete')
    if (!result.authorized) return result.response
    const { profile } = result

    const body = await req.json()
    const parsed = BatchDeleteSchema.safeParse(body)
    if (!parsed.success) {
      return apiResponse.error('参数校验失败', 400, ErrorCode.VALIDATION_ERROR, parsed.error.flatten())
    }

    const count = await paperService.batchDeletePapers(profile, parsed.data.ids, parsed.data.force ?? false)
    return apiResponse.success({ deleted: count })
  } catch (err) {
    console.error('[Papers DELETE] 异常:', err)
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
