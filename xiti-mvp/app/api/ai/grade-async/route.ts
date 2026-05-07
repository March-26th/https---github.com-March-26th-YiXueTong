import { NextRequest } from 'next/server'
import { checkPermission } from '@/lib/auth/rbac'
import { enqueueGradeJob } from '@/services/queue.service'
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

const AsyncGradeSchema = z.object({
  batches: z.array(BatchSchema).min(1),
})

export async function POST(req: NextRequest) {
  try {
    const result = await checkPermission(req, 'grade:create')
    if (!result.authorized) return result.response
    const { profile } = result

    const body = await req.json()
    const parsed = AsyncGradeSchema.safeParse(body)
    if (!parsed.success) {
      return apiResponse.error('参数校验失败', 400, ErrorCode.VALIDATION_ERROR, parsed.error.flatten())
    }

    const jobIds: string[] = []
    for (const batch of parsed.data.batches) {
      const jobId = await enqueueGradeJob({ batch, schoolId: profile.schoolId })
      jobIds.push(jobId)
    }

    return apiResponse.success({ jobIds, count: jobIds.length })
  } catch (err) {
    console.error('[Async Grade POST] 异常:', err)
    return apiResponse.error(
      err instanceof Error ? err.message : '服务器内部错误',
      500,
      ErrorCode.INTERNAL_ERROR,
    )
  }
}
