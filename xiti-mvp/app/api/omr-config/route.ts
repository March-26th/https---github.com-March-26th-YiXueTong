import { NextRequest } from 'next/server'
import { checkPermission } from '@/lib/auth/rbac'
import { prisma } from '@/lib/prisma/client'
import { Prisma } from '@prisma/client'
import { apiResponse } from '@/lib/api/response'
import { ErrorCode } from '@/lib/api/errors'
import { z } from 'zod'

const OMR_CONFIG_KEY = 'omr_config_v1'

const OmrConfigSchema = z.object({
  binarizeMethod: z.enum(['fixed', 'otsu', 'adaptive']).default('fixed'),
  fixedThreshold: z.number().min(0).max(255).default(128),
  minFilledRatio: z.number().min(0).max(1).default(0.15),
  minGapRatio: z.number().min(0).max(1).default(0.08),
  cornerMarginRatio: z.number().min(0.1).max(0.5).default(0.3),
})

export async function GET(req: NextRequest) {
  try {
    const result = await checkPermission(req, 'omr_config:read')
    if (!result.authorized) return result.response
    const { profile } = result

    const config = await prisma.appConfig.findUnique({
      where: { schoolId_key: { schoolId: profile.schoolId, key: OMR_CONFIG_KEY } },
    })

    if (!config) {
      return apiResponse.success({
        binarizeMethod: 'fixed',
        fixedThreshold: 128,
        minFilledRatio: 0.15,
        minGapRatio: 0.08,
        cornerMarginRatio: 0.3,
      })
    }

    return apiResponse.success(config.value)
  } catch (err) {
    console.error('[OMR Config GET] 异常:', err)
    return apiResponse.error(
      err instanceof Error ? err.message : '服务器内部错误',
      500,
      ErrorCode.INTERNAL_ERROR,
    )
  }
}

export async function PUT(req: NextRequest) {
  try {
    const result = await checkPermission(req, 'omr_config:update')
    if (!result.authorized) return result.response
    const { profile } = result

    const body = await req.json()
    const parsed = OmrConfigSchema.safeParse(body)
    if (!parsed.success) {
      return apiResponse.error('参数校验失败', 400, ErrorCode.VALIDATION_ERROR, parsed.error.flatten())
    }

    const config = await prisma.appConfig.upsert({
      where: { schoolId_key: { schoolId: profile.schoolId, key: OMR_CONFIG_KEY } },
      update: { value: parsed.data as unknown as Prisma.InputJsonValue },
      create: { schoolId: profile.schoolId, key: OMR_CONFIG_KEY, value: parsed.data as unknown as Prisma.InputJsonValue },
    })

    return apiResponse.success(config.value)
  } catch (err) {
    console.error('[OMR Config PUT] 异常:', err)
    return apiResponse.error(
      err instanceof Error ? err.message : '服务器内部错误',
      500,
      ErrorCode.INTERNAL_ERROR,
    )
  }
}
