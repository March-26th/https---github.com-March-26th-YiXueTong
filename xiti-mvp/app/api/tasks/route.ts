import { NextRequest } from 'next/server'
import { checkPermission } from '@/lib/auth/rbac'
import { getJobStatus, listJobs, GRADE_QUEUE, OCR_QUEUE, DEAD_LETTER_QUEUE } from '@/services/queue.service'
import { apiResponse } from '@/lib/api/response'
import { ErrorCode } from '@/lib/api/errors'

export async function GET(req: NextRequest) {
  try {
    const result = await checkPermission(req, 'task:read')
    if (!result.authorized) return result.response

    const { searchParams } = req.nextUrl
    const action = searchParams.get('action') ?? 'list'

    if (action === 'status') {
      const jobId = searchParams.get('jobId')
      const queue = searchParams.get('queue') ?? GRADE_QUEUE
      if (!jobId) return apiResponse.error('jobId 为必填项', 400, ErrorCode.VALIDATION_ERROR)

      const status = await getJobStatus(queue, jobId)
      if (!status) return apiResponse.error('任务不存在', 404, ErrorCode.NOT_FOUND)
      return apiResponse.success(status)
    }

    const queue = searchParams.get('queue') ?? GRADE_QUEUE
    const state = searchParams.get('state') ?? 'active'
    const page = Number(searchParams.get('page') ?? '1')
    const pageSize = Number(searchParams.get('pageSize') ?? '20')

    const jobs = await listJobs(queue, state, page, pageSize)
    return apiResponse.success(jobs, { page, pageSize, total: jobs.length })
  } catch (err) {
    console.error('[Tasks GET] 异常:', err)
    return apiResponse.error(
      err instanceof Error ? err.message : '服务器内部错误',
      500,
      ErrorCode.INTERNAL_ERROR,
    )
  }
}
