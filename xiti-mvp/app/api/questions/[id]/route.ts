import { NextRequest } from 'next/server'
import { checkPermission } from '@/lib/auth/rbac'
import { z } from 'zod'
import { apiResponse } from '@/lib/api/response'
import { ErrorCode } from '@/lib/api/errors'
import * as questionService from '@/services/question.service'

const QuestionUpdateSchema = z.object({
  content: z.string().min(1).optional(),
  contentPlain: z.string().optional(),
  subject: z.enum([
    'MATHEMATICS', 'PHYSICS', 'CHEMISTRY', 'BIOLOGY',
    'HISTORY', 'GEOGRAPHY', 'POLITICS', 'CHINESE', 'ENGLISH',
  ]).optional(),
  questionType: z.enum([
    'SINGLE_CHOICE', 'MULTIPLE_CHOICE', 'FILL_IN_BLANK',
    'CALCULATION', 'SHORT_ANSWER', 'ESSAY', 'COMPREHENSION',
  ]).optional(),
  answer: z.record(z.string(), z.unknown()).optional(),
  explanation: z.record(z.string(), z.unknown()).optional(),
  difficulty: z.number().int().min(1).max(5).optional(),
  source: z.string().optional(),
  status: z.enum(['DRAFT', 'PENDING_REVIEW', 'PUBLISHED']).optional(),
  rejectReason: z.string().nullable().optional(),
  knowledgePointIds: z.array(z.number()).optional(),
})

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const result = await checkPermission(req, 'question:read')
    if (!result.authorized) return result.response
    const { profile } = result

    const { id } = await params
    const question = await questionService.getQuestion(profile, id)
    if (!question) return apiResponse.error('题目不存在', 404, ErrorCode.NOT_FOUND)

    return apiResponse.success(question)
  } catch (err) {
    console.error('[Question GET] 异常:', err)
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
    const result = await checkPermission(req, 'question:update')
    if (!result.authorized) return result.response
    const { profile } = result

    const { id } = await params
    const body = await req.json()
    const parsed = QuestionUpdateSchema.safeParse(body)
    if (!parsed.success) {
      return apiResponse.error('参数校验失败', 400, ErrorCode.VALIDATION_ERROR, parsed.error.flatten())
    }

    const question = await questionService.updateQuestion(profile, id, parsed.data)
    return apiResponse.success(question)
  } catch (err) {
    console.error('[Question PUT] 异常:', err)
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

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const result = await checkPermission(req, 'question:delete')
    if (!result.authorized) return result.response
    const { profile } = result

    const { id } = await params
    await questionService.deleteQuestion(profile, id)
    return apiResponse.deleted()
  } catch (err) {
    console.error('[Question DELETE] 异常:', err)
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
    const result = await checkPermission(req, 'question:update')
    if (!result.authorized) return result.response
    const { profile } = result

    const { id } = await params
    const body = await req.json()
    const action = body.action as string

    if (action === 'submit-review') {
      const updated = await questionService.submitQuestionForReview(profile, id)
      return apiResponse.success(updated)
    }

    return apiResponse.error('未知的 action 参数', 400, ErrorCode.VALIDATION_ERROR)
  } catch (err) {
    console.error('[Question POST] 异常:', err)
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
