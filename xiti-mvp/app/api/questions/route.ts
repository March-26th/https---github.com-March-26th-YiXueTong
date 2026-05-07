import { NextRequest } from 'next/server'
import { checkPermission } from '@/lib/auth/rbac'
import { z } from 'zod'
import { apiResponse } from '@/lib/api/response'
import { ErrorCode } from '@/lib/api/errors'
import * as questionService from '@/services/question.service'

const QuestionCreateSchema = z.object({
  subject: z.string(),
  questionType: z.string(),
  content: z.string().min(1),
  contentPlain: z.string().optional(),
  answer: z.record(z.string(), z.unknown()),
  explanation: z.record(z.string(), z.unknown()).optional(),
  difficulty: z.number().int().min(1).max(5),
  source: z.string().optional(),
  knowledgePointIds: z.array(z.number()).optional(),
  bankType: z.enum(['PERSONAL', 'SCHOOL', 'PUBLIC']).optional(),
})

const BatchDeleteSchema = z.object({
  ids: z.array(z.string()).min(1),
})

const BatchApproveSchema = z.object({
  ids: z.array(z.string()).min(1),
  action: z.enum(['approve', 'reject']),
  rejectReason: z.string().optional(),
})

export async function GET(req: NextRequest) {
  try {
    const result = await checkPermission(req, 'question:read')
    if (!result.authorized) return result.response
    const { profile } = result

    const { searchParams } = req.nextUrl
    const page = Number(searchParams.get('page') ?? '1')
    const pageSize = Number(searchParams.get('pageSize') ?? '20')

    const { questions, total } = await questionService.listQuestions(profile, {
      subject: searchParams.get('subject') ?? undefined,
      questionType: searchParams.get('questionType') ?? undefined,
      difficulty: searchParams.get('difficulty') ?? undefined,
      knowledgePointId: searchParams.get('knowledgePointId') ?? undefined,
      bankType: (searchParams.get('bankType') as 'PERSONAL' | 'SCHOOL' | 'PUBLIC') ?? undefined,
      q: searchParams.get('q') ?? undefined,
      page,
      pageSize,
    })

    return apiResponse.success(questions, { page, pageSize, total })
  } catch (err) {
    console.error('[Questions GET] 异常:', err)
    return apiResponse.error(
      err instanceof Error ? err.message : '服务器内部错误',
      500,
      ErrorCode.INTERNAL_ERROR,
    )
  }
}

export async function POST(req: NextRequest) {
  try {
    const result = await checkPermission(req, 'question:create')
    if (!result.authorized) return result.response
    const { profile } = result

    const body = await req.json()
    const parsed = QuestionCreateSchema.safeParse(body)
    if (!parsed.success) {
      return apiResponse.error('参数校验失败', 400, ErrorCode.VALIDATION_ERROR, parsed.error.flatten())
    }

    const question = await questionService.createQuestion(profile, parsed.data)
    return apiResponse.created(question)
  } catch (err) {
    console.error('[Questions POST] 异常:', err)
    return apiResponse.error(
      err instanceof Error ? err.message : '服务器内部错误',
      500,
      ErrorCode.INTERNAL_ERROR,
    )
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const result = await checkPermission(req, 'question:delete')
    if (!result.authorized) return result.response
    const { profile } = result

    const body = await req.json()
    const parsed = BatchDeleteSchema.safeParse(body)
    if (!parsed.success) {
      return apiResponse.error('参数校验失败', 400, ErrorCode.VALIDATION_ERROR, parsed.error.flatten())
    }

    const count = await questionService.batchDeleteQuestions(profile, parsed.data.ids)
    return apiResponse.success({ deleted: count })
  } catch (err) {
    console.error('[Questions DELETE] 异常:', err)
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

export async function PATCH(req: NextRequest) {
  try {
    const result = await checkPermission(req, 'question:approve')
    if (!result.authorized) return result.response
    const { profile } = result

    const body = await req.json()
    const parsed = BatchApproveSchema.safeParse(body)
    if (!parsed.success) {
      return apiResponse.error('参数校验失败', 400, ErrorCode.VALIDATION_ERROR, parsed.error.flatten())
    }

    const res = await questionService.batchApproveQuestions(profile, parsed.data.ids, parsed.data.action, parsed.data.rejectReason)
    return apiResponse.success(res)
  } catch (err) {
    console.error('[Questions PATCH] 异常:', err)
    return apiResponse.error(
      err instanceof Error ? err.message : '服务器内部错误',
      500,
      ErrorCode.INTERNAL_ERROR,
    )
  }
}
