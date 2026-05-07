import { NextRequest } from 'next/server'
import { checkPermission } from '@/lib/auth/rbac'
import { enqueueOcrJob } from '@/services/queue.service'
import { apiResponse } from '@/lib/api/response'
import { ErrorCode } from '@/lib/api/errors'

export async function POST(req: NextRequest) {
  try {
    const result = await checkPermission(req, 'grade:create')
    if (!result.authorized) return result.response
    const { profile } = result

    const formData = await req.formData()
    const paperId = formData.get('paperId') as string | null
    const questionIdsRaw = formData.get('questionIds') as string | null
    const questionIds = questionIdsRaw ? questionIdsRaw.split(',').filter(Boolean) : undefined

    const files: Array<{ buffer: string; url: string; filename: string }> = []
    for (const f of formData.getAll('images')) {
      if (f instanceof File) {
        const buffer = Buffer.from(await f.arrayBuffer()).toString('base64')
        files.push({ buffer, url: '', filename: f.name })
      }
    }
    const single = formData.get('image')
    if (single instanceof File) {
      const buffer = Buffer.from(await single.arrayBuffer()).toString('base64')
      files.push({ buffer, url: '', filename: single.name })
    }

    if (files.length === 0) {
      return apiResponse.error('images 为必填项', 400, ErrorCode.VALIDATION_ERROR)
    }

    const jobId = await enqueueOcrJob({
      images: files,
      paperId: paperId ?? undefined,
      questionIds,
      schoolId: profile.schoolId,
    })

    return apiResponse.success({ jobId })
  } catch (err) {
    console.error('[Async OCR POST] 异常:', err)
    return apiResponse.error(
      err instanceof Error ? err.message : '服务器内部错误',
      500,
      ErrorCode.INTERNAL_ERROR,
    )
  }
}
