import { NextRequest } from 'next/server'
import { checkPermission } from '@/lib/auth/rbac'
import { gradeBatches } from '@/services/ai-grading.service'
import { z } from 'zod'
import { apiResponse } from '@/lib/api/response'
import { ErrorCode } from '@/lib/api/errors'

const BatchSchema = z.object({
  paperId: z.string(),
  imageUrls: z.array(z.string()).min(1),
  studentNumber: z.string(),
  studentName: z.string(),
  studentId: z.string().optional(),
  answers: z.array(z.object({
    questionId: z.string(),
    studentAnswer: z.string(),
    needsReview: z.boolean(),
    regionImageBase64: z.string().optional(),
    blankIndex: z.number().optional(),
  })),
})

const GradeSchema = z.object({
  batches: z.array(BatchSchema).min(1),
})

export async function POST(req: NextRequest) {
  try {
    const result = await checkPermission(req, 'grade:create')
    if (!result.authorized) return result.response
    const { profile } = result

    const body = await req.json()
    const parsed = GradeSchema.safeParse(body)
    if (!parsed.success) {
      return apiResponse.error('参数校验失败', 400, ErrorCode.VALIDATION_ERROR, parsed.error.flatten())
    }

    const results = await gradeBatches(parsed.data.batches, profile.schoolId)
    return apiResponse.success({ results, count: results.length })
  } catch (err) {
    console.error('[AI Grade POST] 异常:', err)
    return apiResponse.error(
      err instanceof Error ? err.message : '服务器内部错误',
      500,
      ErrorCode.INTERNAL_ERROR,
    )
  }
}
