import { NextRequest } from 'next/server'
import { checkPermission } from '@/lib/auth/rbac'
import { z } from 'zod'
import { apiResponse } from '@/lib/api/response'
import { ErrorCode } from '@/lib/api/errors'
import * as appConfigService from '@/services/app-config.service'

const AppConfigUpdateSchema = z.object({
  key: z.string().min(1).optional(),
  value: z.any().optional(),
  schoolId: z.number().int().optional(),
})

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const result = await checkPermission(req, 'app_config:update')
    if (!result.authorized) return result.response

    const { id } = await params
    const body = await req.json()
    const parsed = AppConfigUpdateSchema.safeParse(body)
    if (!parsed.success) {
      return apiResponse.error('参数校验失败', 400, ErrorCode.VALIDATION_ERROR, parsed.error.flatten())
    }

    const config = await appConfigService.updateConfig(Number(id), parsed.data)
    return apiResponse.success(config)
  } catch (err) {
    console.error('[AppConfig PUT] 异常:', err)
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
    const result = await checkPermission(req, 'app_config:update')
    if (!result.authorized) return result.response

    const { id } = await params
    await appConfigService.deleteConfig(Number(id))
    return apiResponse.deleted()
  } catch (err) {
    console.error('[AppConfig DELETE] 异常:', err)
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
