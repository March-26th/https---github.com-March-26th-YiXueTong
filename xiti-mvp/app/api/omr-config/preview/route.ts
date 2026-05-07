import { NextRequest } from 'next/server'
import { checkPermission } from '@/lib/auth/rbac'
import { prisma } from '@/lib/prisma/client'
import sharp from 'sharp'
import { apiResponse } from '@/lib/api/response'
import { ErrorCode } from '@/lib/api/errors'
import { detectCorners, expectedCornersPx, type Point } from '@/lib/answer-sheet/contour-detect'

interface OmrConfig {
  binarizeMethod: 'fixed' | 'otsu' | 'adaptive'
  fixedThreshold: number
  minFilledRatio: number
  minGapRatio: number
  cornerMarginRatio: number
}

async function getOmrConfig(schoolId: number): Promise<OmrConfig> {
  try {
    const config = await prisma.appConfig.findUnique({
      where: { schoolId_key: { schoolId, key: 'omr_config_v1' } },
    })
    if (config?.value && typeof config.value === 'object') {
      const v = config.value as Record<string, unknown>
      return {
        binarizeMethod: (v.binarizeMethod as OmrConfig['binarizeMethod']) ?? 'fixed',
        fixedThreshold: typeof v.fixedThreshold === 'number' ? v.fixedThreshold : 128,
        minFilledRatio: typeof v.minFilledRatio === 'number' ? v.minFilledRatio : 0.15,
        minGapRatio: typeof v.minGapRatio === 'number' ? v.minGapRatio : 0.08,
        cornerMarginRatio: typeof v.cornerMarginRatio === 'number' ? v.cornerMarginRatio : 0.3,
      }
    }
  } catch {}
  return { binarizeMethod: 'fixed', fixedThreshold: 128, minFilledRatio: 0.15, minGapRatio: 0.08, cornerMarginRatio: 0.3 }
}

export async function POST(req: NextRequest) {
  try {
    const result = await checkPermission(req, 'omr_config:read')
    if (!result.authorized) return result.response
    const { profile } = result

    const formData = await req.formData()
    const file = formData.get('image') as File | null
    if (!file) return apiResponse.error('image 为必填项', 400, ErrorCode.VALIDATION_ERROR)

    const configOverride = formData.get('config') as string | null
    let omrConfig: OmrConfig
    if (configOverride) {
      try {
        omrConfig = JSON.parse(configOverride) as OmrConfig
      } catch {
        return apiResponse.error('config 参数格式错误', 400, ErrorCode.VALIDATION_ERROR)
      }
    } else {
      omrConfig = await getOmrConfig(profile.schoolId)
    }

    const buffer = Buffer.from(await file.arrayBuffer())

    let detectedCorners: [Point, Point, Point, Point] | null = null
    let expectedCorners: [Point, Point, Point, Point] | null = null
    try {
      const { data: rawData, info: rawInfo } = await sharp(buffer)
        .ensureAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true })
      const detected = await detectCorners(new Uint8Array(rawData), rawInfo.width, rawInfo.height, rawInfo.channels)
      if (detected) {
        detectedCorners = detected.corners
      }
      expectedCorners = expectedCornersPx(rawInfo.width, rawInfo.height)
    } catch (err) {
      console.warn('[OMR Preview] 角标检测失败:', err instanceof Error ? err.message : err)
    }

    const { data: grayData, info } = await sharp(buffer)
      .grayscale()
      .raw()
      .toBuffer({ resolveWithObject: true })

    const threshold = omrConfig.fixedThreshold
    const minFilledRatio = omrConfig.minFilledRatio
    const minGapRatio = omrConfig.minGapRatio

    const bubbleSize = Math.round(Math.min(info.width, info.height) * 0.025)
    const gridCols = 4
    const gridRows = 5
    const startX = Math.round(info.width * 0.1)
    const startY = Math.round(info.height * 0.3)
    const spacingX = Math.round(info.width * 0.2)
    const spacingY = Math.round(info.height * 0.1)

    const bubbles: Array<{
      option: string
      row: number
      col: number
      cx: number
      cy: number
      r: number
      fillRatio: number
    }> = []

    const options = ['A', 'B', 'C', 'D']

    for (let row = 0; row < gridRows; row++) {
      for (let col = 0; col < gridCols; col++) {
        const cx = startX + col * spacingX
        const cy = startY + row * spacingY
        const r = bubbleSize

        let dark = 0, total = 0
        for (let y = Math.max(0, cy - r); y <= Math.min(info.height - 1, cy + r); y++) {
          for (let x = Math.max(0, cx - r); x <= Math.min(info.width - 1, cx + r); x++) {
            if ((x - cx) ** 2 + (y - cy) ** 2 <= r ** 2) {
              total++
              if (grayData[y * info.width + x] < threshold) dark++
            }
          }
        }

        const fillRatio = total > 0 ? dark / total : 0
        bubbles.push({
          option: options[col],
          row,
          col,
          cx,
          cy,
          r,
          fillRatio,
        })
      }
    }

    const results: Array<{
      questionIndex: number
      options: Array<{ option: string; fillRatio: number; filled: boolean }>
      detected: string | null
      needsReview: boolean
    }> = []

    for (let row = 0; row < gridRows; row++) {
      const rowBubbles = bubbles.filter((b) => b.row === row)
      const sorted = [...rowBubbles].sort((a, b) => b.fillRatio - a.fillRatio)
      const top = sorted[0]?.fillRatio ?? 0
      const second = sorted[1]?.fillRatio ?? 0

      const detected = top >= minFilledRatio ? sorted[0].option : null
      const needsReview = top >= minFilledRatio && (top - second) < minGapRatio

      results.push({
        questionIndex: row + 1,
        options: rowBubbles.map((b) => ({
          option: b.option,
          fillRatio: Math.round(b.fillRatio * 1000) / 1000,
          filled: b.fillRatio >= minFilledRatio,
        })),
        detected,
        needsReview,
      })
    }

    return apiResponse.success({
      imageSize: { width: info.width, height: info.height },
      bubbles,
      results,
      config: omrConfig,
      detectedCorners,
      expectedCorners,
    })
  } catch (err) {
    console.error('[OMR Preview POST] 异常:', err)
    return apiResponse.error(
      err instanceof Error ? err.message : '预览失败',
      500,
      ErrorCode.INTERNAL_ERROR,
    )
  }
}
