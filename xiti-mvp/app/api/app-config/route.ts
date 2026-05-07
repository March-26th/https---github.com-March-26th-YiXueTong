import { NextRequest } from 'next/server'
import { checkPermission } from '@/lib/auth/rbac'
import { z } from 'zod'
import { apiResponse } from '@/lib/api/response'
import { ErrorCode } from '@/lib/api/errors'
import * as appConfigService from '@/services/app-config.service'

export async function GET(req: NextRequest) {
  try {
    const result = await checkPermission(req, 'app_config:read')
    if (!result.authorized) return result.response

    const { searchParams } = req.nextUrl
    const page = Number(searchParams.get('page') ?? '1')
    const pageSize = Number(searchParams.get('pageSize') ?? '20')
    const key = searchParams.get('key') ?? undefined

    const { configs, total } = await appConfigService.listConfigs({ key, page, pageSize })

    return apiResponse.success(configs, { page, pageSize, total })
  } catch (err) {
    console.error('[AppConfig GET] 异常:', err)
    return apiResponse.error(
      err instanceof Error ? err.message : '服务器内部错误',
      500,
      ErrorCode.INTERNAL_ERROR,
    )
  }
}

const AppConfigCreateSchema = z.object({
  key: z.string().min(1),
  value: z.any(),
  schoolId: z.number().int(),
})

export async function POST(req: NextRequest) {
  try {
    const result = await checkPermission(req, 'app_config:update')
    if (!result.authorized) return result.response

    const body = await req.json()
    const parsed = AppConfigCreateSchema.safeParse(body)
    if (!parsed.success) {
      return apiResponse.error('参数校验失败', 400, ErrorCode.VALIDATION_ERROR, parsed.error.flatten())
    }

    const config = await appConfigService.createConfig(parsed.data)
    return apiResponse.created(config)
  } catch (err) {
    console.error('[AppConfig POST] 异常:', err)
    if (err instanceof Error && err.message.includes('已存在')) {
      return apiResponse.error(err.message, 409, ErrorCode.CONFLICT)
    }
    return apiResponse.error(
      err instanceof Error ? err.message : '服务器内部错误',
      500,
      ErrorCode.INTERNAL_ERROR,
    )
  }
}
