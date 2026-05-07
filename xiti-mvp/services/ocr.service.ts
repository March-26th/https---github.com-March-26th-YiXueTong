import sharp from 'sharp'
import jsQR from 'jsqr'
import { prisma } from '@/lib/prisma/client'
import { decodePayload, verifyPayload, type QrPayload } from '@/lib/answer-sheet/qr'
import { ANSWER_SHEET_CONSTANTS, type AnswerSheetLayoutJson } from '@/lib/answer-sheet/constants'
import { processImageBuffer } from './mineru.service'
import { detectCorners, expectedCornersPx, type Point } from '@/lib/answer-sheet/contour-detect'
import { computeHomography } from '@/lib/answer-sheet/homography'
import { applyPerspectiveWarp, getWarpOutputDimensions, WARP_OUTPUT_WIDTH, WARP_OUTPUT_HEIGHT } from '@/lib/answer-sheet/warp'

const DEFAULT_MIN_FILLED_RATIO = 0.15
const DEFAULT_MIN_GAP_RATIO = 0.08
const DEFAULT_FIXED_THRESHOLD = 128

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
        fixedThreshold: typeof v.fixedThreshold === 'number' ? v.fixedThreshold : DEFAULT_FIXED_THRESHOLD,
        minFilledRatio: typeof v.minFilledRatio === 'number' ? v.minFilledRatio : DEFAULT_MIN_FILLED_RATIO,
        minGapRatio: typeof v.minGapRatio === 'number' ? v.minGapRatio : DEFAULT_MIN_GAP_RATIO,
        cornerMarginRatio: typeof v.cornerMarginRatio === 'number' ? v.cornerMarginRatio : 0.3,
      }
    }
  } catch {}
  return {
    binarizeMethod: 'fixed',
    fixedThreshold: DEFAULT_FIXED_THRESHOLD,
    minFilledRatio: DEFAULT_MIN_FILLED_RATIO,
    minGapRatio: DEFAULT_MIN_GAP_RATIO,
    cornerMarginRatio: 0.3,
  }
}

type Quad = [Point, Point, Point, Point]

export type RegionShape = { shape: 'rect'; x: number; y: number; width: number; height: number } | { shape: 'quad'; points: Quad }

function warpQuad(
  homography: ReturnType<typeof computeHomography>,
  rect: { x: number; y: number; width: number; height: number },
): Quad {
  const [tl, tr, br, bl] = [
    homography.transform(rect.x, rect.y),
    homography.transform(rect.x + rect.width, rect.y),
    homography.transform(rect.x + rect.width, rect.y + rect.height),
    homography.transform(rect.x, rect.y + rect.height),
  ]
  return [
    { x: Math.round(tl[0]), y: Math.round(tl[1]) },
    { x: Math.round(tr[0]), y: Math.round(tr[1]) },
    { x: Math.round(br[0]), y: Math.round(br[1]) },
    { x: Math.round(bl[0]), y: Math.round(bl[1]) },
  ]
}

function warpRect(
  homography: ReturnType<typeof computeHomography>,
  rect: { x: number; y: number; width: number; height: number },
): { x: number; y: number; width: number; height: number } {
  const corners = [
    homography.transform(rect.x, rect.y),
    homography.transform(rect.x + rect.width, rect.y),
    homography.transform(rect.x, rect.y + rect.height),
    homography.transform(rect.x + rect.width, rect.y + rect.height),
  ]
  const xs = corners.map((c) => c[0])
  const ys = corners.map((c) => c[1])
  const minX = Math.round(Math.min(...xs))
  const minY = Math.round(Math.min(...ys))
  const maxX = Math.round(Math.max(...xs))
  const maxY = Math.round(Math.max(...ys))
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY }
}

export interface OCRAnswer {
  questionId: string
  studentAnswer: string
  confidence: number
  needsReview: boolean
  regionImageBase64?: string
  page?: number
  blankIndex?: number
}

export interface StudentBatch {
  paperId: string
  imageUrls: string[]
  studentNumber: string
  studentNumberConfident: boolean
  studentName: string
  studentNameConfident: boolean
  studentId?: string
  pagesProvided: number[]
  totalPages: number
  answers: OCRAnswer[]
  studentNumberImageBase64?: string
  studentNameImageBase64?: string
  cornerStatus: 'ok' | 'fail'
}

export interface RecognizedPaperInfo {
  paperId: string
  paperTitle: string
  studentCount: number
  batches: StudentBatch[]
}

export interface RecognizeResult {
  batches: StudentBatch[]
  debugLogs: string[]
  recognizedPapers: RecognizedPaperInfo[]
}

export interface PrescanRegion {
  questionId: string
  sortOrder: number
  page: number
  region: RegionShape
}

export interface PrescanImageInfo {
  index: number
  filename: string
  qrOk: boolean
  paperId?: string
  paperTitle?: string
  cornerOk: boolean
  detectedCorners?: [Point, Point, Point, Point]
  expectedCorners?: [Point, Point, Point, Point]
  imgWidth: number
  imgHeight: number
  regions: PrescanRegion[]
  studentNumberRegion?: RegionShape
  studentNameRegion?: RegionShape
  qrRegion?: RegionShape
}

export interface PrescanResult {
  images: PrescanImageInfo[]
  debugLogs: string[]
}

async function tryReadQr(imageBuffer: Buffer, filename?: string, logs?: string[]): Promise<QrPayload | null> {
  try {
    const metadata = await sharp(imageBuffer).metadata()

    if (!metadata.width || !metadata.height) {
      const msg = `[QR] ${filename || 'unknown'} - 无法读取图片尺寸`
      console.log(msg)
      logs?.push(msg)
      return null
    }

    const C = ANSWER_SHEET_CONSTANTS
    const scaleMmX = metadata.width / C.page.widthMm
    const scaleMmY = metadata.height / C.page.heightMm
    const qrLeft = Math.max(0, Math.floor((C.qrCode.x - 5) * scaleMmX))
    const qrTop = Math.max(0, Math.floor((C.qrCode.y - 5) * scaleMmY))
    const qrWidth = Math.min(metadata.width - qrLeft, Math.ceil((C.qrCode.widthMm + 10) * scaleMmX))
    const qrHeight = Math.min(metadata.height - qrTop, Math.ceil((C.qrCode.heightMm + 10) * scaleMmY))

    const scanStrategies: Array<{ label: string; pipeline: sharp.Sharp }> = [
      {
        label: '全图扫描',
        pipeline: sharp(imageBuffer).resize({ width: 1240, withoutEnlargement: true }).ensureAlpha().raw(),
      },
      {
        label: 'QR区域裁剪',
        pipeline: sharp(imageBuffer).extract({ left: qrLeft, top: qrTop, width: qrWidth, height: qrHeight }).ensureAlpha().raw(),
      },
    ]

    for (const strategy of scanStrategies) {
      try {
        const { data, info } = await strategy.pipeline.toBuffer({ resolveWithObject: true })

        const expectedLength = info.width * info.height * info.channels
        if (data.length !== expectedLength) {
          logs?.push(`[QR] ${filename || 'unknown'} - ${strategy.label}: 数据长度不匹配`)
          continue
        }

        const result = jsQR(new Uint8ClampedArray(data), info.width, info.height)

        if (result) {
          logs?.push(`[QR] ${filename || 'unknown'} - ${strategy.label}: 检测到二维码，内容: ${result.data.substring(0, 50)}...`)

          const payload = decodePayload(result.data)

          const verification = verifyPayload(payload)
          if (!verification.valid) {
            const msg = `[QR] ${filename || 'unknown'} - 签名校验失败: ${verification.reason}`
            console.error(msg)
            logs?.push(msg)
            return null
          }

          logs?.push(`[QR] ${filename || 'unknown'} - 识别成功, paperId: ${payload.paperId}, layoutHash: ${payload.layoutHash.substring(0, 8)}...`)
          return payload
        }

        logs?.push(`[QR] ${filename || 'unknown'} - ${strategy.label}: 未检测到二维码 (${info.width}x${info.height})`)
      } catch (e) {
        logs?.push(`[QR] ${filename || 'unknown'} - ${strategy.label}: 异常 ${e instanceof Error ? e.message : 'unknown'}`)
      }
    }

    return null
  } catch (err) {
    const msg = `[QR] ${filename || 'unknown'} - 异常: ${err instanceof Error ? err.message : '未知错误'}`
    console.error(msg, err)
    logs?.push(msg)
    return null
  }
}

async function recognizeStudentNumber(
  pageImageBuffer: Buffer,
  box: NonNullable<AnswerSheetLayoutJson['studentNumberBox']>,
): Promise<{ value: string; confident: boolean; imageBase64: string }> {
  const meta = await sharp(pageImageBuffer).metadata()
  const imgW = meta.width!
  const imgH = meta.height!

  const left = Math.round(box.region.x * imgW)
  const top = Math.round(box.region.y * imgH)
  const w = Math.min(Math.round(box.region.width * imgW), imgW - left)
  const h = Math.min(Math.round(box.region.height * imgH), imgH - top)

  const cropBuffer = await sharp(pageImageBuffer)
    .extract({ left, top, width: Math.max(1, w), height: Math.max(1, h) })
    .png()
    .toBuffer()
  const imageBase64 = `data:image/png;base64,${cropBuffer.toString('base64')}`

  try {
    const result = await processImageBuffer(cropBuffer, 'student-number')

    const rawText = result.markdown || ''
    const digits = rawText.replace(/\D/g, '')
    const confident = digits.length > 0
    return { value: digits || '????', confident, imageBase64 }
  } catch (err) {
    console.error('[OCR] 考号识别失败:', err instanceof Error ? err.message : err)
    return { value: '????', confident: false, imageBase64 }
  }
}

async function recognizeStudentName(
  pageImageBuffer: Buffer,
  box: NonNullable<AnswerSheetLayoutJson['studentNameBox']>,
): Promise<{ value: string; confident: boolean; imageBase64: string }> {
  const meta = await sharp(pageImageBuffer).metadata()
  const imgW = meta.width!
  const imgH = meta.height!

  const left = Math.round(box.region.x * imgW)
  const top = Math.round(box.region.y * imgH)
  const w = Math.min(Math.round(box.region.width * imgW), imgW - left)
  const h = Math.min(Math.round(box.region.height * imgH), imgH - top)

  const cropBuffer = await sharp(pageImageBuffer)
    .extract({ left, top, width: Math.max(1, w), height: Math.max(1, h) })
    .png()
    .toBuffer()
  const imageBase64 = `data:image/png;base64,${cropBuffer.toString('base64')}`

  try {
    const result = await processImageBuffer(cropBuffer, 'student-name')

    const rawText = result.markdown || ''
    const cleaned = rawText
      .replace(/!\[.*?\]\(.*?\)/g, '')
      .replace(/^#+\s*/gm, '')
      .replace(/[*_~`>|\\]/g, '')
    const name = cleaned.replace(/[\s\d]/g, '').trim()
    const confident = name.length > 0
    return { value: name || '未知', confident, imageBase64 }
  } catch (err) {
    console.error('[OCR] 姓名识别失败:', err instanceof Error ? err.message : err)
    return { value: '未知', confident: false, imageBase64 }
  }
}

export async function recognizeChoice(
  imageBuffer: Buffer,
  questionId: string,
  bubbles: AnswerSheetLayoutJson['regions'][0]['bubbles'],
  imgW: number,
  imgH: number,
  offsetX: number,
  offsetY: number,
  omrConfig?: OmrConfig,
): Promise<OCRAnswer> {
  if (!bubbles?.length) {
    return { questionId, studentAnswer: '', confidence: 0, needsReview: true }
  }

  const threshold = omrConfig?.fixedThreshold ?? DEFAULT_FIXED_THRESHOLD
  const minFilledRatio = omrConfig?.minFilledRatio ?? DEFAULT_MIN_FILLED_RATIO
  const minGapRatio = omrConfig?.minGapRatio ?? DEFAULT_MIN_GAP_RATIO

  const { data: grayData, info } = await sharp(imageBuffer)
    .grayscale()
    .raw()
    .toBuffer({ resolveWithObject: true })

  const fillRatios: Record<string, number> = {}
  const options = ['A', 'B', 'C', 'D'] as const

  for (const bubble of bubbles) {
    const fullPageCx = Math.round(bubble.x * imgW)
    const fullPageCy = Math.round(bubble.y * imgH)
    const r = Math.round(bubble.r * Math.min(imgW, imgH))

    const cx = fullPageCx - offsetX
    const cy = fullPageCy - offsetY

    const x0 = Math.max(0, cx - r)
    const y0 = Math.max(0, cy - r)
    const x1 = Math.min(info.width - 1, cx + r)
    const y1 = Math.min(info.height - 1, cy + r)

    let dark = 0, total = 0
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        if ((x - cx) ** 2 + (y - cy) ** 2 <= r ** 2) {
          total++
          if (grayData[y * info.width + x] < threshold) dark++
        }
      }
    }
    fillRatios[bubble.option] = total > 0 ? dark / total : 0
  }

  const sorted = options.slice().sort((a, b) => (fillRatios[b] ?? 0) - (fillRatios[a] ?? 0))
  const top = fillRatios[sorted[0]] ?? 0
  const second = fillRatios[sorted[1]] ?? 0

  if (top < minFilledRatio) {
    return { questionId, studentAnswer: '', confidence: 0, needsReview: true }
  }
  if (top - second < minGapRatio) {
    return { questionId, studentAnswer: sorted[0], confidence: top - second, needsReview: true }
  }
  return { questionId, studentAnswer: sorted[0], confidence: Math.min(1, (top - second) * 5), needsReview: false }
}

async function recognizeSubjective(
  imageBuffer: Buffer,
  questionId: string,
): Promise<OCRAnswer> {
  try {
    const result = await processImageBuffer(imageBuffer, `question-${questionId}`)

    const text = result.markdown || ''

    return {
      questionId,
      studentAnswer: text || '[未识别到内容]',
      confidence: text ? 0.85 : 0,
      needsReview: !text,
    }
  } catch {
    return { questionId, studentAnswer: '[OCR 识别失败]', confidence: 0, needsReview: true }
  }
}

async function recognizeFillBlank(
  imageBuffer: Buffer,
  questionId: string,
  blankIndex: number,
): Promise<OCRAnswer> {
  try {
    const result = await processImageBuffer(imageBuffer, `fillblank-${questionId}-${blankIndex}`)
    const text = result.markdown || ''
    return {
      questionId,
      studentAnswer: text.trim(),
      confidence: text ? 0.85 : 0,
      needsReview: !text,
      blankIndex,
    }
  } catch {
    return { questionId, studentAnswer: '', confidence: 0, needsReview: true, blankIndex }
  }
}

async function recognizePageRegions(
  pageImageBuffer: Buffer,
  fullPageWidth: number,
  fullPageHeight: number,
  layout: AnswerSheetLayoutJson,
  pageNum: number,
  omrConfig?: OmrConfig,
): Promise<OCRAnswer[]> {
  const meta = await sharp(pageImageBuffer).metadata()
  const imgW = meta.width!
  const imgH = meta.height!

  const answers: OCRAnswer[] = []
  const regions = layout.regions.filter((r) => r.page === pageNum)

  for (const region of regions) {
    const { x, y, width, height } = region.region
    const left = Math.round(x * imgW)
    const top = Math.round(y * imgH)
    const w = Math.min(Math.round(width * imgW), imgW - left)
    const h = Math.min(Math.round(height * imgH), imgH - top)

    const regionBuffer = await sharp(pageImageBuffer)
      .extract({ left, top, width: Math.max(1, w), height: Math.max(1, h) })
      .png()
      .toBuffer()

    const regionBase64 = `data:image/png;base64,${regionBuffer.toString('base64')}`

    let answer: OCRAnswer
    if (region.isObjective && region.bubbles?.length) {
      answer = await recognizeChoice(
        regionBuffer, region.questionId, region.bubbles,
        fullPageWidth, fullPageHeight,
        left, top, omrConfig
      )
    } else if (region.isObjective && region.blankIndex !== undefined) {
      answer = await recognizeFillBlank(regionBuffer, region.questionId, region.blankIndex)
    } else {
      answer = await recognizeSubjective(regionBuffer, region.questionId)
    }
    answer.regionImageBase64 = regionBase64
    answer.page = pageNum
    answers.push(answer)
  }

  return answers
}

interface ExtractedRegion {
  layoutRegion: AnswerSheetLayoutJson['regions'][number]
  buffer: Buffer
  regionImageBase64: string
  pageNum: number
  imgW: number
  imgH: number
  cropLeft: number
  cropTop: number
}

async function extractPageRegions(
  pageImageBuffer: Buffer,
  layout: AnswerSheetLayoutJson,
  pageNum: number,
): Promise<ExtractedRegion[]> {
  const meta = await sharp(pageImageBuffer).metadata()
  const imgW = meta.width!
  const imgH = meta.height!

  const result: ExtractedRegion[] = []
  const regions = layout.regions.filter((r) => r.page === pageNum)

  for (const region of regions) {
    const { x, y, width, height } = region.region
    const left = Math.round(x * imgW)
    const top = Math.round(y * imgH)
    const w = Math.min(Math.round(width * imgW), imgW - left)
    const h = Math.min(Math.round(height * imgH), imgH - top)

    const regionBuffer = await sharp(pageImageBuffer)
      .extract({ left, top, width: Math.max(1, w), height: Math.max(1, h) })
      .png()
      .toBuffer()

    result.push({
      layoutRegion: region,
      buffer: regionBuffer,
      regionImageBase64: `data:image/png;base64,${regionBuffer.toString('base64')}`,
      pageNum,
      imgW,
      imgH,
      cropLeft: left,
      cropTop: top,
    })
  }

  return result
}

async function stitchVertical(topBuffer: Buffer, bottomBuffer: Buffer): Promise<Buffer> {
  const topMeta = await sharp(topBuffer).metadata()
  const bottomMeta = await sharp(bottomBuffer).metadata()
  const maxWidth = Math.max(topMeta.width!, bottomMeta.width!)

  return sharp({
    create: {
      width: maxWidth,
      height: topMeta.height! + bottomMeta.height!,
      channels: 4,
      background: { r: 255, g: 255, b: 255, alpha: 1 },
    },
  })
    .composite([
      { input: topBuffer, top: 0, left: 0 },
      { input: bottomBuffer, top: topMeta.height!, left: 0 },
    ])
    .png()
    .toBuffer()
}

type PreBatch = {
  paperId: string
  layoutHash?: string
  images: Array<{ buffer: Buffer; url: string; filename: string; page: number; alignedBuffer?: Buffer; cornerOk?: boolean }>
}

function groupByPaperId(
  images: Array<{ buffer: Buffer; url: string; filename: string }>,
  qrResults: Array<QrPayload | null>,
): Map<string, PreBatch[]> {
  const paperGroups = new Map<string, PreBatch[]>()
  let currentBatch: PreBatch | null = null

  images.forEach((img, i) => {
    const payload = qrResults[i]
    if (payload) {
      const paperId = payload.paperId
      const list = paperGroups.get(paperId) ?? []
      const newBatch: PreBatch = {
        paperId,
        layoutHash: payload.layoutHash,
        images: [{ ...img, page: 1 }],
      }
      list.push(newBatch)
      paperGroups.set(paperId, list)
      currentBatch = newBatch
    } else {
      if (!currentBatch) {
        throw new Error(
          `${img.filename} 没有二维码，且在它之前没有带二维码的首页。请调整图片顺序，确保每位学生的首页在前。`,
        )
      }
      const expectedPage = currentBatch.images.length + 1
      currentBatch.images.push({ ...img, page: expectedPage })
    }
  })

  return paperGroups
}

async function alignPageIfNeeded(
  imageBuffer: Buffer,
  filename: string,
  logs: string[],
): Promise<{ alignedBuffer: Buffer; cornerOk: boolean }> {
  try {
    const { data, info } = await sharp(imageBuffer)
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true })

    const detected = await detectCorners(new Uint8Array(data), info.width, info.height, info.channels)
    if (!detected) {
      logs.push(`[ALIGN] ${filename} - 角标检测失败（未找到全部4个角标），使用原图`)
      return { alignedBuffer: imageBuffer, cornerOk: false }
    }

    const detectedPx = detected.corners
    const expectedPx = expectedCornersPx(WARP_OUTPUT_WIDTH, WARP_OUTPUT_HEIGHT)
    const homography = computeHomography(detectedPx, expectedPx)
    const warpedRaw = applyPerspectiveWarp(
      new Uint8Array(data), info.width, info.height, info.channels, homography,
    )

    const { width: outW, height: outH } = getWarpOutputDimensions(info.width, info.height)
    const alignedBuf = await sharp(Buffer.from(warpedRaw), {
      raw: { width: outW, height: outH, channels: 4 },
    }).png().toBuffer()

    logs.push(
      `[ALIGN] ${filename} - 角标全检测，透视校正完成 ` +
      `(${info.width}x${info.height} → ${outW}x${outH})`
    )
    return { alignedBuffer: alignedBuf, cornerOk: true }
  } catch (err) {
    logs.push(`[ALIGN] ${filename} - 对齐异常: ${err instanceof Error ? err.message : '未知错误'}，降级使用原图`)
    return { alignedBuffer: imageBuffer, cornerOk: false }
  }
}

async function processPreBatches(
  preBatches: PreBatch[],
  logs: string[],
  schoolId: number,
  questionIds?: string[],
): Promise<StudentBatch[]> {
  const batches: StudentBatch[] = []
  const omrConfig = await getOmrConfig(schoolId)

  for (const pb of preBatches) {
    const layoutRecord = await prisma.answerSheetLayout.findFirst({
      where: { paperId: pb.paperId },
      orderBy: { createdAt: 'desc' },
    })
    if (!layoutRecord) throw new Error(`试卷 ${pb.paperId} 未发布答题卡，请先在试卷管理中发布试卷`)

    const layout = layoutRecord.layout as unknown as AnswerSheetLayoutJson

    if (pb.layoutHash && pb.layoutHash !== layoutRecord.layoutHash) {
      throw new Error(
        `试卷 ${pb.paperId} 的答题卡布局已变更（QR 中的 layoutHash 与当前不一致），请重新打印答题卡`,
      )
    }

    if (pb.images.length > layout.totalPages) {
      throw new Error(
        `学生批次页数（${pb.images.length}）超过答题卡总页数（${layout.totalPages}），请检查图片是否混页`,
      )
    }

    // 对所有图片进行角标检测与透视校正
    let batchCornerFailed = false
    for (const img of pb.images) {
      const { alignedBuffer, cornerOk } = await alignPageIfNeeded(img.buffer, img.filename, logs)
      img.alignedBuffer = alignedBuffer
      img.cornerOk = cornerOk
      if (!cornerOk) batchCornerFailed = true
    }

    const firstPage = pb.images[0]
    const firstPageBuffer = firstPage.alignedBuffer!
    let studentNumber = ''
    let snConfident = false
    let snImage: string | undefined
    if (layout.studentNumberBox) {
      const sn = await recognizeStudentNumber(firstPageBuffer, layout.studentNumberBox)
      studentNumber = sn.value
      snConfident = sn.confident
      snImage = sn.imageBase64
    }

    let studentNameOcr = ''
    let snNameConfident = false
    let snNameImage: string | undefined
    if (layout.studentNameBox) {
      const sn = await recognizeStudentName(firstPageBuffer, layout.studentNameBox)
      studentNameOcr = sn.value
      snNameConfident = sn.confident
      snNameImage = sn.imageBase64
    }

    let studentId: string | undefined
    let studentName = studentNameOcr || '未知学生'

    if (snConfident && studentNumber && !studentNumber.includes('?')) {
      const profile = await prisma.userProfile.findFirst({
        where: { schoolId, studentNumber },
      })
      if (profile) {
        studentId = profile.id
        studentName = profile.name
        snNameConfident = true
      }
    }

    const allExtracted: ExtractedRegion[] = []
    for (const img of pb.images) {
      const pageBuf = img.alignedBuffer!
      const extracted = await extractPageRegions(pageBuf, layout, img.page)
      allExtracted.push(...extracted)
    }

    const filtered = questionIds && questionIds.length > 0
      ? allExtracted.filter(er => questionIds.includes(er.layoutRegion.questionId))
      : allExtracted

    const groups = new Map<string, ExtractedRegion[]>()
    for (const er of filtered) {
      const key = er.layoutRegion.splitId ?? er.layoutRegion.questionId
      const list = groups.get(key) ?? []
      list.push(er)
      groups.set(key, list)
    }

    const answers: OCRAnswer[] = []
    for (const [, groupRegions] of groups) {
      groupRegions.sort((a, b) => {
        if (a.layoutRegion.splitPart === 'top') return -1
        if (b.layoutRegion.splitPart === 'top') return 1
        return 0
      })

      const first = groupRegions[0]
      const isObjective = first.layoutRegion.isObjective
      const isSplit = groupRegions.length === 2 && !!first.layoutRegion.splitId

      let finalBuffer: Buffer
      let finalRegionImageBase64: string

      if (isSplit) {
        finalBuffer = await stitchVertical(groupRegions[0].buffer, groupRegions[1].buffer)
        finalRegionImageBase64 = `data:image/png;base64,${finalBuffer.toString('base64')}`
      } else {
        finalBuffer = first.buffer
        finalRegionImageBase64 = first.regionImageBase64
      }

      let answer: OCRAnswer
      if (isObjective && first.layoutRegion.bubbles?.length) {
        answer = await recognizeChoice(
          finalBuffer, first.layoutRegion.questionId, first.layoutRegion.bubbles,
          first.imgW, first.imgH,
          first.cropLeft, first.cropTop, omrConfig
        )
      } else if (isObjective && first.layoutRegion.blankIndex !== undefined) {
        answer = await recognizeFillBlank(finalBuffer, first.layoutRegion.questionId, first.layoutRegion.blankIndex)
      } else {
        answer = await recognizeSubjective(finalBuffer, first.layoutRegion.questionId)
      }
      answer.regionImageBase64 = finalRegionImageBase64
      answer.page = first.pageNum
      answers.push(answer)
    }

    batches.push({
      paperId: pb.paperId,
      imageUrls: pb.images.map((i) => i.url),
      studentNumber,
      studentNumberConfident: snConfident,
      studentName,
      studentNameConfident: snNameConfident,
      studentId,
      pagesProvided: pb.images.map((i) => i.page),
      totalPages: layout.totalPages,
      answers,
      studentNumberImageBase64: snImage,
      studentNameImageBase64: snNameImage,
      cornerStatus: batchCornerFailed ? 'fail' : 'ok',
    })
  }

  return batches
}

export async function recognizeBatchUpload(
  images: Array<{ buffer: Buffer; url: string; filename: string }>,
  schoolId: number,
  paperId?: string,
  questionIds?: string[],
): Promise<RecognizeResult> {
  if (images.length === 0) throw new Error('未提供答题卡图片')

  const debugLogs: string[] = []

  debugLogs.push(`开始处理 ${images.length} 张图片，paperId: ${paperId ?? '(自动识别)'}`)
  debugLogs.push(`图片列表: ${images.map(img => img.filename).join(', ')}`)

  const qrResults = await Promise.all(images.map((img) => tryReadQr(img.buffer, img.filename, debugLogs)))

  if (paperId) {
    const filteredImages: Array<{ buffer: Buffer; url: string; filename: string }> = []
    const filteredQr: Array<QrPayload | null> = []

    images.forEach((img, i) => {
      const qr = qrResults[i]
      if (qr && qr.paperId === paperId) {
        filteredImages.push(img)
        filteredQr.push(qr)
      } else if (!qr) {
        filteredImages.push(img)
        filteredQr.push(null)
      }
    })

    if (filteredImages.length === 0) {
      throw new Error(`未找到属于指定试卷（${paperId}）的答题卡`)
    }

    const preBatches: PreBatch[] = []
    let currentBatch: PreBatch | null = null

    filteredImages.forEach((img, i) => {
      const payload = filteredQr[i]
      if (payload) {
        currentBatch = { paperId: payload.paperId, layoutHash: payload.layoutHash, images: [{ ...img, page: 1 }] }
        preBatches.push(currentBatch)
      } else {
        if (!currentBatch) {
          throw new Error(
            `${img.filename} 没有二维码，且在它之前没有带二维码的首页。请调整图片顺序，确保每位学生的首页在前。`,
          )
        }
        currentBatch.images.push({ ...img, page: currentBatch.images.length + 1 })
      }
    })

    const batches = await processPreBatches(preBatches, debugLogs, schoolId, questionIds)

    const paperRecord = await prisma.paper.findUnique({
      where: { id: paperId },
      select: { title: true },
    })

    const recognizedPapers: RecognizedPaperInfo[] = paperRecord
      ? [{ paperId, paperTitle: paperRecord.title, studentCount: batches.length, batches }]
      : [{ paperId, paperTitle: paperId, studentCount: batches.length, batches }]

    return { batches, debugLogs, recognizedPapers }
  }

  const paperGroups = groupByPaperId(images, qrResults)

  const paperIds = Array.from(paperGroups.keys())
  if (paperIds.length === 0) {
    throw new Error('所有图片均无法识别二维码。请确保答题卡首页包含有效二维码。')
  }

  debugLogs.push(`自动识别到 ${paperIds.length} 份试卷: ${paperIds.join(', ')}`)

  const allBatches: StudentBatch[] = []
  const recognizedPapers: RecognizedPaperInfo[] = []

  for (const pid of paperIds) {
    const preBatches = paperGroups.get(pid)!
    const batches = await processPreBatches(preBatches, debugLogs, schoolId, questionIds)

    const paperRecord = await prisma.paper.findUnique({
      where: { id: pid },
      select: { title: true },
    })

    recognizedPapers.push({
      paperId: pid,
      paperTitle: paperRecord?.title ?? pid,
      studentCount: batches.length,
      batches,
    })

    allBatches.push(...batches)
  }

  debugLogs.push(`成功识别 ${allBatches.length} 个学生批次，涉及 ${recognizedPapers.length} 份试卷`)

  return { batches: allBatches, debugLogs, recognizedPapers }
}

export async function prescanImages(
  images: Array<{ buffer: Buffer; filename: string }>,
  onImage?: (info: PrescanImageInfo) => void,
  fallbackPaperId?: string,
): Promise<PrescanResult> {
  const debugLogs: string[] = []
  const result: PrescanImageInfo[] = []

  debugLogs.push(`预扫描 ${images.length} 张图片`)

  let currentPaperId: string | undefined
  let cachedLayout: AnswerSheetLayoutJson | null = null
  let currentPage = 1

  for (let i = 0; i < images.length; i++) {
    const { buffer, filename } = images[i]
    const info: PrescanImageInfo = {
      index: i,
      filename,
      qrOk: false,
      cornerOk: false,
      imgWidth: 0,
      imgHeight: 0,
      regions: [],
    }

    try {
      const metadata = await sharp(buffer).metadata()
      info.imgWidth = metadata.width ?? 0
      info.imgHeight = metadata.height ?? 0

      if (!info.imgWidth || !info.imgHeight) {
        debugLogs.push(`[PRESCAN] ${filename} - 无法读取图片尺寸`)
        result.push(info)
        onImage?.(info)
        continue
      }

      // 1. QR 检测
      const qrPayload = await tryReadQr(buffer, filename, debugLogs)
      if (qrPayload) {
        info.qrOk = true
        info.paperId = qrPayload.paperId
        currentPaperId = qrPayload.paperId
        currentPage = 1
        debugLogs.push(`[PRESCAN] ${filename} - QR 检测成功, paperId=${qrPayload.paperId}, currentPage=1`)
      } else {
        debugLogs.push(`[PRESCAN] ${filename} - QR 未检测到, currentPage=${currentPage}`)
      }

      // 2. 查布局
      let layout: AnswerSheetLayoutJson | null = null
      const lookupPaperId = qrPayload?.paperId ?? currentPaperId ?? fallbackPaperId
      if (lookupPaperId) {
        if (!qrPayload && cachedLayout) {
          layout = cachedLayout
        } else {
          const layoutRecord = await prisma.answerSheetLayout.findFirst({
            where: { paperId: lookupPaperId },
            orderBy: { createdAt: 'desc' },
          })
          if (layoutRecord) {
            layout = layoutRecord.layout as unknown as AnswerSheetLayoutJson
            if (qrPayload) cachedLayout = layout
          }
        }
        if (!qrPayload && lookupPaperId) {
          info.paperId = lookupPaperId
        }
        if (layout && qrPayload) {
          const paperRecord = await prisma.paper.findUnique({
            where: { id: qrPayload.paperId },
            select: { title: true },
          })
          info.paperTitle = paperRecord?.title
        }
      }

      // 3. 角标检测
      const { data: rawData, info: rawInfo } = await sharp(buffer)
        .ensureAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true })

      let homography: ReturnType<typeof computeHomography> | null = null
      const detected = await detectCorners(
        new Uint8Array(rawData), rawInfo.width, rawInfo.height, rawInfo.channels,
      )
      if (detected) {
        info.cornerOk = true
        info.detectedCorners = detected.corners
        info.expectedCorners = expectedCornersPx(rawInfo.width, rawInfo.height)
        homography = computeHomography(info.expectedCorners, detected.corners)
      } else {
        info.expectedCorners = expectedCornersPx(rawInfo.width, rawInfo.height)
      }

      // 4. 区域边界（归一化 → 像素），仅筛选当前页码的区域
      if (layout) {
        const pageRegions = layout.regions.filter((r) => r.page === currentPage)
        debugLogs.push(`[PRESCAN] ${filename} - layout 找到, currentPage=${currentPage}, pageRegions=${pageRegions.length}, totalRegions=${layout.regions.length}`)
        for (const region of pageRegions) {
          const rawRegion = {
            x: region.region.x * info.imgWidth,
            y: region.region.y * info.imgHeight,
            width: region.region.width * info.imgWidth,
            height: region.region.height * info.imgHeight,
          }
          info.regions.push({
            questionId: region.questionId,
            sortOrder: region.sortOrder,
            page: region.page,
            region: homography
              ? { shape: 'quad', points: warpQuad(homography, rawRegion) }
              : {
                  shape: 'rect',
                  x: Math.round(rawRegion.x),
                  y: Math.round(rawRegion.y),
                  width: Math.round(rawRegion.width),
                  height: Math.round(rawRegion.height),
                },
          })
        }
      } else {
        debugLogs.push(`[PRESCAN] ${filename} - layout 为 null, lookupPaperId=${lookupPaperId}, currentPage=${currentPage}`)
      }

      // 5. 学生考号区 + 二维码区（仅首页）
      if (info.qrOk || currentPage === 1) {
        if (layout?.studentNumberBox) {
          const sn = layout.studentNumberBox.region
          const rawSN = {
            x: sn.x * info.imgWidth,
            y: sn.y * info.imgHeight,
            width: sn.width * info.imgWidth,
            height: sn.height * info.imgHeight,
          }
          info.studentNumberRegion = homography
            ? { shape: 'quad', points: warpQuad(homography, rawSN) }
            : { shape: 'rect', x: Math.round(rawSN.x), y: Math.round(rawSN.y), width: Math.round(rawSN.width), height: Math.round(rawSN.height) }
        } else {
          const C = ANSWER_SHEET_CONSTANTS
          const scaleMmX = info.imgWidth / C.page.widthMm
          const scaleMmY = info.imgHeight / C.page.heightMm
          const nl = C.studentInfo.numberLine
          const rawSN = {
            x: nl.startX * scaleMmX,
            y: (nl.y - nl.heightMm) * scaleMmY,
            width: nl.widthMm * scaleMmX,
            height: nl.heightMm * scaleMmY,
          }
          info.studentNumberRegion = homography
            ? { shape: 'quad', points: warpQuad(homography, rawSN) }
            : { shape: 'rect', x: Math.round(rawSN.x), y: Math.round(rawSN.y), width: Math.round(rawSN.width), height: Math.round(rawSN.height) }
        }

        if (layout?.studentNameBox) {
          const sn = layout.studentNameBox.region
          const rawName = {
            x: sn.x * info.imgWidth,
            y: sn.y * info.imgHeight,
            width: sn.width * info.imgWidth,
            height: sn.height * info.imgHeight,
          }
          info.studentNameRegion = homography
            ? { shape: 'quad', points: warpQuad(homography, rawName) }
            : { shape: 'rect', x: Math.round(rawName.x), y: Math.round(rawName.y), width: Math.round(rawName.width), height: Math.round(rawName.height) }
        } else {
          const C = ANSWER_SHEET_CONSTANTS
          const scaleMmX = info.imgWidth / C.page.widthMm
          const scaleMmY = info.imgHeight / C.page.heightMm
          const nml = C.studentInfo.nameLine
          const rawName = {
            x: nml.startX * scaleMmX,
            y: (nml.y - nml.heightMm) * scaleMmY,
            width: nml.widthMm * scaleMmX,
            height: nml.heightMm * scaleMmY,
          }
          info.studentNameRegion = homography
            ? { shape: 'quad', points: warpQuad(homography, rawName) }
            : { shape: 'rect', x: Math.round(rawName.x), y: Math.round(rawName.y), width: Math.round(rawName.width), height: Math.round(rawName.height) }
        }

        {
          const C = ANSWER_SHEET_CONSTANTS
          const scaleMmX = info.imgWidth / C.page.widthMm
          const scaleMmY = info.imgHeight / C.page.heightMm
          const rawQR = {
            x: C.qrCode.x * scaleMmX,
            y: C.qrCode.y * scaleMmY,
            width: C.qrCode.widthMm * scaleMmX,
            height: C.qrCode.heightMm * scaleMmY,
          }
          info.qrRegion = homography
            ? { shape: 'quad', points: warpQuad(homography, rawQR) }
            : { shape: 'rect', x: Math.round(rawQR.x), y: Math.round(rawQR.y), width: Math.round(rawQR.width), height: Math.round(rawQR.height) }
        }
      }

      if (!layout) {
        debugLogs.push(`[PRESCAN] ${filename} - 布局未找到，仅显示常数推定区域（考号、二维码）`)
      } else {
        debugLogs.push(`[PRESCAN] ${filename} - 布局区域 ${info.regions.length} 个`)
      }
    } catch (err) {
      debugLogs.push(`[PRESCAN] ${filename} - 异常: ${err instanceof Error ? err.message : '未知错误'}`)
    }

    result.push(info)
    onImage?.(info)

    currentPage++
  }

  const qrOkCount = result.filter((r) => r.qrOk).length
  const cornerOkCount = result.filter((r) => r.cornerOk).length
  debugLogs.push(
    `预扫描完成: QR ${qrOkCount}/${result.length}, 角标 ${cornerOkCount}/${result.length}`
  )

  return { images: result, debugLogs }
}