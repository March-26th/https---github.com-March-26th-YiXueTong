import { NextRequest } from 'next/server'
import { checkPermission } from '@/lib/auth/rbac'
import { z } from 'zod'
import { apiResponse } from '@/lib/api/response'
import { ErrorCode } from '@/lib/api/errors'
import * as schoolService from '@/services/school.service'

const SchoolUpdateSchema = z.object({
  name: z.string().min(1).optional(),
  address: z.string().optional(),
})

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const result = await checkPermission(req, 'school:update')
    if (!result.authorized) return result.response

    const { id } = await params
    const body = await req.json()
    const parsed = SchoolUpdateSchema.safeParse(body)
    if (!parsed.success) {
      return apiResponse.error('参数校验失败', 400, ErrorCode.VALIDATION_ERROR, parsed.error.flatten())
    }

    const school = await schoolService.updateSchool(Number(id), parsed.data)
    return apiResponse.success(school)
  } catch (err) {
    console.error('[School PUT] 异常:', err)
    if (err instanceof Error && err.message.includes('不存在')) {
      return apiResponse.error(err.message, 404, ErrorCode.NOT_FOUND)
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
    const result = await checkPermission(req, 'school:delete')
    if (!result.authorized) return result.response
    const { profile } = result

    const { id } = await params
    const body = req.headers.get('content-type')?.includes('json')
      ? await req.json().catch(() => ({}))
      : {}
    const migrateToSchoolId = body.migrateToSchoolId ? Number(body.migrateToSchoolId) : undefined

    const deleteResult = await schoolService.deleteSchool(profile, Number(id), migrateToSchoolId)
    return apiResponse.success(deleteResult)
  } catch (err) {
    console.error('[School DELETE] 异常:', err)
    if (err instanceof Error && (err.message.includes('不存在') || err.message.includes('关联数据') || err.message.includes('不能将'))) {
      const msg = err.message
      const status = msg.includes('不存在') ? 404 : 400
      const code = msg.includes('不存在') ? ErrorCode.NOT_FOUND : ErrorCode.VALIDATION_ERROR
      return apiResponse.error(msg, status, code)
    }
    return apiResponse.error(
      err instanceof Error ? err.message : '服务器内部错误',
      500,
      ErrorCode.INTERNAL_ERROR,
    )
  }
}
