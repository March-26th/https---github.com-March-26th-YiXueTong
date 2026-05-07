/**
 * 答题卡模板常量（MVP 强约束）
 * 参考 PLAN.md §9.1.2
 *
 * 修改此文件会导致已发布试卷的 layoutHash 失效。
 */
export const ANSWER_SHEET_CONSTANTS = {
  page: { widthMm: 210, heightMm: 297 },
  margin: { top: 20, bottom: 20, left: 15, right: 15 },
  cornerMarker: { sizeMm: 5, offsetMm: 5 },

  // 二维码：仅第 1 页（左上，上移 10mm），21×21mm Version 1
  qrCode: { x: 15, y: 10, widthMm: 21, heightMm: 21 },

  // 学生信息区：右上方，与左上二维码保持距离
  studentInfo: {
    x: 85,
    y: 10,
    widthMm: 110,
    titleY: 12,
    nameLabelY: 20,
    nameLine: {
      startX: 100,
      y: 22,
      widthMm: 66,
      heightMm: 10,
    },
    numberLabelY: 30,
    numberLine: {
      startX: 100,
      y: 32,
      widthMm: 66,
      heightMm: 10,
    },
  },

  // 页脚：居中显示页码
  footer: {
    yMm: 287,        // 距上 287mm（底边 10mm 处）
  },

  // 选择题：三栏布局
  choiceArea: {
    startY: 55,
    rowHeightMm: 22,
    bubbleDiameterMm: 4,
    bubbleGapMm: 6.5,
    columns: 1,
    columnWidthMm: 180,
    columnGapMm: 0,
    questionNumberWidthMm: 10,
    firstBubbleOffsetMm: 12,
  },

  fillBlankArea: {
    gapAfterChoiceMm: 8,
    rowHeightMm: 16,
    lineStartXMm: 20,
    lineWidthMm: 25,
    lineHeightMm: 8,
    columns: 1,
    columnWidthMm: 180,
    columnGapMm: 0,
    questionNumberWidthMm: 10,
    firstLineOffsetMm: 12,
  },

  // 主观题区
  subjectiveArea: {
    gapAfterChoiceMm: 8,
    fixedHeightMm: 60,
    leftMm: 20,
    widthMm: 170,
    continuePageStartYMm: 20 + 8,
    sectionTitleHeightMm: 8,
    questionTitleHeightMm: 8,
    titleBoxGapMm: 2,
    questionGapMm: 5,
  },
} as const

export interface AnswerSheetLayoutJson {
  page: { widthMm: number; heightMm: number }
  totalPages: number
  studentNumberBox?: {
    region: { x: number; y: number; width: number; height: number }
  }
  studentNameBox?: {
    region: { x: number; y: number; width: number; height: number }
  }
  regions: Array<{
    questionId: string
    sortOrder: number
    isObjective: boolean
    page: number
    region: { x: number; y: number; width: number; height: number }
    bubbles?: Array<{
      option: 'A' | 'B' | 'C' | 'D'
      x: number
      y: number
      r: number
    }>
    blankIndex?: number
    splitId?: string
    splitPart?: 'top' | 'bottom'
  }>
}
