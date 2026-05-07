import { createHash } from 'node:crypto'
import {
  ANSWER_SHEET_CONSTANTS,
  type AnswerSheetLayoutJson,
} from './constants'

export interface QuestionForLayout {
  questionId: string
  sortOrder: number
  isObjective: boolean
  isFillBlank?: boolean
  blankCount?: number
  score: number
}

/**
 * 选择题三栏布局：按行优先填充
 *   栏索引  col = (i) mod 3
 *   行索引  row = floor(i / 3)
 * 换句话说：题 1→左上，题 2→中上，题 3→右上，题 4→左二行...
 * 这样相邻序号在水平方向排列，学生扫视更自然。
 */
function choicePos(i: number) {
  const col = i % ANSWER_SHEET_CONSTANTS.choiceArea.columns
  const row = Math.floor(i / ANSWER_SHEET_CONSTANTS.choiceArea.columns)
  return { col, row }
}

export interface GenerateLayoutOptions {
  subjectiveHeights?: Record<string, number>
  questionTitleHeights?: Record<string, number>
  measuredSubjectiveRegions?: Record<string, { page: number; region: { x: number; y: number; width: number; height: number } }>
  measuredChoiceRegions?: Record<string, { page: number; region: { x: number; y: number; width: number; height: number }; bubbles: Array<{ option: string; x: number; y: number; r: number }> }>
  measuredStudentInfo?: {
    nameLine: { page: number; region: { x: number; y: number; width: number; height: number } }
    numberLine: { page: number; region: { x: number; y: number; width: number; height: number } }
  }
  measuredFillBlankRegions?: Record<string, { page: number; region: { x: number; y: number; width: number; height: number }; blankIndex: number }[]>
}

export function generateLayout(
  questions: QuestionForLayout[],
  options: GenerateLayoutOptions = {},
): AnswerSheetLayoutJson {
  const { page, margin, choiceArea, fillBlankArea, subjectiveArea: subjectiveAreaDefault, studentInfo } = ANSWER_SHEET_CONSTANTS
  const subjectiveArea = { ...subjectiveAreaDefault }
  const subjectiveHeights = options.subjectiveHeights ?? {}

  const objectives = questions.filter((q) => q.isObjective && !q.isFillBlank)
  const fillBlanks = questions.filter((q) => q.isFillBlank)
  const subjectives = questions.filter((q) => !q.isObjective)

  const minSide = Math.min(page.widthMm, page.heightMm)

  // ─── 考号方格整体区域 ────────────────────────────────────────────────────
  const measuredStudentInfo = options.measuredStudentInfo
  const nl = studentInfo.numberLine
  const studentNumberBox = measuredStudentInfo
    ? { region: measuredStudentInfo.numberLine.region }
    : {
        region: {
          x: nl.startX / page.widthMm,
          y: (nl.y - nl.heightMm) / page.heightMm,
          width: nl.widthMm / page.widthMm,
          height: nl.heightMm / page.heightMm,
        },
      }

  const nml = studentInfo.nameLine
  const studentNameBox = measuredStudentInfo
    ? { region: measuredStudentInfo.nameLine.region }
    : {
        region: {
          x: nml.startX / page.widthMm,
          y: (nml.y - nml.heightMm) / page.heightMm,
          width: nml.widthMm / page.widthMm,
          height: nml.heightMm / page.heightMm,
        },
      }

  const regions: AnswerSheetLayoutJson['regions'] = []

  // ─── 选择题（单列） ──────────────────────────────────────────────────────
  const measuredChoiceRegions = options.measuredChoiceRegions
  objectives.forEach((q, i) => {
    const measured = measuredChoiceRegions?.[q.questionId]
    if (measured) {
      regions.push({
        questionId: q.questionId,
        sortOrder: q.sortOrder,
        isObjective: true,
        page: measured.page,
        region: measured.region,
        bubbles: measured.bubbles.map((b) => ({
          option: b.option as 'A' | 'B' | 'C' | 'D',
          x: b.x,
          y: b.y,
          r: b.r,
        })),
      })
      return
    }

    const { col, row } = choicePos(i)
    const colLeftMm = margin.left + col * (choiceArea.columnWidthMm + choiceArea.columnGapMm)
    const yCenterMm = choiceArea.startY + row * choiceArea.rowHeightMm + choiceArea.rowHeightMm / 2
    const rMm = choiceArea.bubbleDiameterMm / 2
    const firstBubbleCx = colLeftMm + choiceArea.firstBubbleOffsetMm

    regions.push({
      questionId: q.questionId,
      sortOrder: q.sortOrder,
      isObjective: true,
      page: 1,
      region: {
        x: colLeftMm / page.widthMm,
        y: (yCenterMm - choiceArea.rowHeightMm / 2) / page.heightMm,
        width: choiceArea.columnWidthMm / page.widthMm,
        height: choiceArea.rowHeightMm / page.heightMm,
      },
      bubbles: (['A', 'B', 'C', 'D'] as const).map((option, k) => ({
        option,
        x: (firstBubbleCx + k * choiceArea.bubbleGapMm) / page.widthMm,
        y: yCenterMm / page.heightMm,
        r: rMm / minSide,
      })),
    })
  })

  // ─── 填空题区（选择题与主观题之间） ──────────────────────────────────────
  const page1ChoiceBlockMm = objectives.length > 0
    ? objectives.length * choiceArea.rowHeightMm
    : 0

  let fillBlankStartY = choiceArea.startY + page1ChoiceBlockMm
  if (objectives.length > 0) {
    fillBlankStartY += fillBlankArea.gapAfterChoiceMm
  }

  // ─── 填空题区（使用 DOM 测量值） ──────────────────────────────────────────
  const measuredFillBlankRegions = options.measuredFillBlankRegions
  for (const fb of fillBlanks) {
    const measured = measuredFillBlankRegions?.[fb.questionId]
    if (measured) {
      for (const slot of measured) {
        regions.push({
          questionId: fb.questionId,
          sortOrder: fb.sortOrder,
          isObjective: true,
          page: slot.page,
          region: slot.region,
          blankIndex: slot.blankIndex,
        })
      }
      continue
    }

    const blanks = fb.blankCount ?? 1
    const qIdx = fillBlanks.indexOf(fb)
    const yTopMm = fillBlankStartY + qIdx * fillBlankArea.rowHeightMm

    for (let b = 0; b < blanks; b++) {
      regions.push({
        questionId: fb.questionId,
        sortOrder: fb.sortOrder,
        isObjective: true,
        page: 1,
        region: {
          x: margin.left / page.widthMm,
          y: yTopMm / page.heightMm,
          width: fillBlankArea.columnWidthMm / page.widthMm,
          height: fillBlankArea.rowHeightMm / page.heightMm,
        },
        blankIndex: b,
      })
    }
  }

  const fillBlankBlockMm = fillBlanks.length > 0
    ? fillBlanks.length * fillBlankArea.rowHeightMm + fillBlankArea.gapAfterChoiceMm
    : 0

  // ─── 主观题分页 ──────────────────────────────────────────────────────────

  const page1StartY =
    fillBlankStartY + fillBlankBlockMm +
    subjectiveArea.sectionTitleHeightMm
  const page1BudgetMm = page.heightMm - margin.bottom - page1StartY

  const pageNStartY = subjectiveArea.continuePageStartYMm
  const pageNBudgetMm = page.heightMm - margin.bottom - pageNStartY

  let currentPage = 1
  let yCursorMm = page1StartY
  let remainingMm = page1BudgetMm

  const getHeight = (questionId: string) =>
    subjectiveHeights[questionId] ?? subjectiveAreaDefault.fixedHeightMm

  const getTitleHeight = (questionId: string) =>
    options.questionTitleHeights?.[questionId] ?? subjectiveAreaDefault.questionTitleHeightMm

  const MIN_SPLIT_HEIGHT_MM = 20

  const measured = options.measuredSubjectiveRegions

  for (const q of subjectives) {
    if (measured) {
      const fullKey = q.questionId
      const topKey = `${q.questionId}:top`
      const bottomKey = `${q.questionId}:bottom`

      if (measured[fullKey]) {
        const m = measured[fullKey]
        regions.push({
          questionId: q.questionId,
          sortOrder: q.sortOrder,
          isObjective: false,
          page: m.page,
          region: m.region,
        })
        continue
      }

      if (measured[topKey] && measured[bottomKey]) {
        const mTop = measured[topKey]
        const mBottom = measured[bottomKey]
        regions.push({
          questionId: q.questionId,
          sortOrder: q.sortOrder,
          isObjective: false,
          page: mTop.page,
          region: mTop.region,
          splitId: q.questionId,
          splitPart: 'top',
        })
        regions.push({
          questionId: q.questionId,
          sortOrder: q.sortOrder,
          isObjective: false,
          page: mBottom.page,
          region: mBottom.region,
          splitId: q.questionId,
          splitPart: 'bottom',
        })
        continue
      }

      if (measured[topKey]) {
        const m = measured[topKey]
        regions.push({
          questionId: q.questionId,
          sortOrder: q.sortOrder,
          isObjective: false,
          page: m.page,
          region: m.region,
          splitId: q.questionId,
          splitPart: 'top',
        })
        continue
      }

      if (measured[bottomKey]) {
        const m = measured[bottomKey]
        regions.push({
          questionId: q.questionId,
          sortOrder: q.sortOrder,
          isObjective: false,
          page: m.page,
          region: m.region,
          splitId: q.questionId,
          splitPart: 'bottom',
        })
        continue
      }
    }

    const qHeight = getHeight(q.questionId)
    const titleH = getTitleHeight(q.questionId)
    const tbGap = subjectiveAreaDefault.titleBoxGapMm
    const qPerQuestionMm = titleH + tbGap + qHeight + subjectiveAreaDefault.questionGapMm

    if (qPerQuestionMm > remainingMm) {
      const titleGap = titleH + tbGap + subjectiveAreaDefault.questionGapMm
      const availableForBox = remainingMm - titleGap

      if (availableForBox >= MIN_SPLIT_HEIGHT_MM) {
        const splitId = q.questionId
        const substLeftMm = margin.left
        const substWidthMm = page.widthMm - margin.left - margin.right

        const topBoxTopMm = yCursorMm + titleH + tbGap
        regions.push({
          questionId: q.questionId,
          sortOrder: q.sortOrder,
          isObjective: false,
          page: currentPage,
          region: {
            x: substLeftMm / page.widthMm,
            y: topBoxTopMm / page.heightMm,
            width: substWidthMm / page.widthMm,
            height: availableForBox / page.heightMm,
          },
          splitId,
          splitPart: 'top',
        })

        yCursorMm += titleGap + availableForBox

        const bottomHeight = qHeight - availableForBox
        currentPage += 1
        yCursorMm = pageNStartY
        remainingMm = pageNBudgetMm

        const bottomBoxTopMm = pageNStartY
        regions.push({
          questionId: q.questionId,
          sortOrder: q.sortOrder,
          isObjective: false,
          page: currentPage,
          region: {
            x: substLeftMm / page.widthMm,
            y: bottomBoxTopMm / page.heightMm,
            width: substWidthMm / page.widthMm,
            height: bottomHeight / page.heightMm,
          },
          splitId,
          splitPart: 'bottom',
        })

        yCursorMm += bottomHeight + subjectiveAreaDefault.questionGapMm
        remainingMm -= bottomHeight + subjectiveAreaDefault.questionGapMm
      } else {
        currentPage += 1
        yCursorMm = pageNStartY
        remainingMm = pageNBudgetMm

        const boxTopMm = yCursorMm + titleH + tbGap
        const substLeftMm = margin.left
        const substWidthMm = page.widthMm - margin.left - margin.right
        regions.push({
          questionId: q.questionId,
          sortOrder: q.sortOrder,
          isObjective: false,
          page: currentPage,
          region: {
            x: substLeftMm / page.widthMm,
            y: boxTopMm / page.heightMm,
            width: substWidthMm / page.widthMm,
            height: qHeight / page.heightMm,
          },
        })

        yCursorMm += qPerQuestionMm
        remainingMm -= qPerQuestionMm
      }
    } else {
      const boxTopMm = yCursorMm + titleH + tbGap

      const substLeftMm = margin.left
      const substWidthMm = page.widthMm - margin.left - margin.right

      regions.push({
        questionId: q.questionId,
        sortOrder: q.sortOrder,
        isObjective: false,
        page: currentPage,
        region: {
          x: substLeftMm / page.widthMm,
          y: boxTopMm / page.heightMm,
          width: substWidthMm / page.widthMm,
          height: qHeight / page.heightMm,
        },
      })

      yCursorMm += qPerQuestionMm
      remainingMm -= qPerQuestionMm
    }
  }

  const totalPages = Math.max(
    1,
    regions.reduce((max, r) => Math.max(max, r.page), 1),
  )

  return {
    page,
    totalPages,
    studentNumberBox,
    studentNameBox,
    regions,
  }
}

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value)
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`
  const obj = value as Record<string, unknown>
  const keys = Object.keys(obj).sort()
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(obj[k])}`).join(',')}}`
}

export function computeLayoutHash(layout: AnswerSheetLayoutJson): string {
  return createHash('sha256').update(canonicalJson(layout)).digest('hex')
}

// 导出给前端预览使用
export { choicePos }
