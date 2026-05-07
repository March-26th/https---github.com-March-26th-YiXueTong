'use client'

import { Fragment, useCallback, useEffect, useLayoutEffect, useReducer, useRef, useState } from 'react'
import { useParams } from 'next/navigation'
import { Button, Spin, message } from 'antd'
import { MinusOutlined, PlusOutlined } from '@ant-design/icons'
import { QRCodeSVG } from 'qrcode.react'
import MathContent from '@/components/MathContent'
import { ANSWER_SHEET_CONSTANTS } from '@/lib/answer-sheet/constants'
import { countBlanks, parseChoiceContent } from '@/lib/question-content'
import { apiGet, apiPost } from '@/lib/api/client'

const MM = 3.7795275591
function mm(v: number) { return v * MM }
const C = ANSWER_SHEET_CONSTANTS
const SA = C.subjectiveArea
const SI = C.studentInfo
const NL = SI.numberLine
const NML = SI.nameLine
const CA = C.choiceArea
const FB = C.fillBlankArea
const FOOTER = C.footer

const MIN_SUBJECTIVE_HEIGHT = 40
const MAX_SUBJECTIVE_HEIGHT = 120
const HEIGHT_STEP = 5
const MIN_BLANK_LINE_WIDTH = 15
const MAX_BLANK_LINE_WIDTH = 80

// ─── 类型 ────────────────────────────────────────────────────────────────────

interface PaperQuestion {
  id: number
  sortOrder: number
  score: number
  isObjective: boolean
  question: { id: string; content: string; questionType: string }
}

interface PageItem {
  pq: PaperQuestion
  partialHeight?: number
  isContinuation?: boolean
}

interface Paper {
  id: string
  title: string
  subject: string
  totalScore: number
  paperQuestions: PaperQuestion[]
}

interface PublishResult {
  layoutId: string
  layoutHash: string
  totalPages: number
  qrPayload: string | null
}

// ─── 大题分组检测 ──────────────────────────────────────────────────────────

type SectionType = 'choice' | 'fillBlank' | 'subjective'

interface SectionInfo {
  type: SectionType
  label: string
}

function detectSections(paperQuestions: PaperQuestion[]): {
  grouped: boolean
  sections: SectionInfo[]
} {
  const sorted = [...paperQuestions].sort((a, b) => a.sortOrder - b.sortOrder)
  if (sorted.length === 0) return { grouped: true, sections: [] }

  const getType = (pq: PaperQuestion): SectionType =>
    pq.question.questionType === 'FILL_IN_BLANK' ? 'fillBlank'
      : pq.isObjective ? 'choice'
      : 'subjective'

  const groups: SectionType[] = []
  for (const pq of sorted) {
    const t = getType(pq)
    if (groups.length === 0 || groups[groups.length - 1] !== t) {
      groups.push(t)
    }
  }

  const seen = new Set<SectionType>()
  for (const g of groups) {
    if (seen.has(g)) return { grouped: false, sections: [] }
    seen.add(g)
  }

  const cnNums = ['一', '二', '三', '四', '五']
  const typeLabels: Record<SectionType, string> = {
    choice: '选择题',
    fillBlank: '填空题',
    subjective: '解答题',
  }
  const sections = groups.map((type, i) => ({
    type,
    label: `${cnNums[i]}、${typeLabels[type]}`,
  }))

  return { grouped: true, sections }
}

// ─── 分页 ────────────────────────────────────────────────────────────────────

function paginate(
  objectives: PaperQuestion[],
  fillBlanks: PaperQuestion[],
  subjectives: PaperQuestion[],
  heights: Record<string, number>,
  defaultHeight: number,
  titleHeights: Record<string, number>,
  measuredSectionHeights: Record<string, number>,
  measuredSubjTopMm: Record<string, number>,
): PageItem[][] {
  const getH = (qId: string) => heights[qId] ?? defaultHeight
  const getTH = (qId: string) => titleHeights[qId] ?? SA.questionTitleHeightMm
  const qMm = (qId: string) => getTH(qId) + SA.titleBoxGapMm + getH(qId) + SA.questionGapMm

  const page1ChoiceMm = measuredSectionHeights.choice ?? (objectives.length > 0 ? objectives.length * CA.rowHeightMm : 0)
  const page1FillBlankMm = measuredSectionHeights.fillBlank ?? (fillBlanks.length > 0 ? fillBlanks.length * FB.rowHeightMm : 0)
  const gapsMm =
    (objectives.length > 0 ? FB.gapAfterChoiceMm : 0) +
    (fillBlanks.length > 0 ? FB.gapAfterChoiceMm : 0)
  const sectionTitlesMm =
    SA.sectionTitleHeightMm *
    (1 + (fillBlanks.length > 0 ? 1 : 0) + 1)
  const fallbackPage1StartY =
    CA.startY + page1ChoiceMm + page1FillBlankMm + gapsMm + sectionTitlesMm

  const page1MaxMm = C.page.heightMm - C.margin.bottom
  const pageNMaxMm = C.page.heightMm - C.margin.bottom - SA.continuePageStartYMm

  const MIN_SPLIT_HEIGHT_MM = 20
  const pages: PageItem[][] = [[]]
  let pageIdx = 0

  for (const pq of subjectives) {
    const qId = pq.question.id
    const need = qMm(qId)
    const qH = getH(qId)
    const titleH = getTH(qId)
    const titleGap = titleH + SA.titleBoxGapMm + SA.questionGapMm

    if (pageIdx === 0) {
      const measuredTop = measuredSubjTopMm[qId]
      if (measuredTop != null) {
        const available = page1MaxMm - measuredTop
        if (need <= available) {
          pages[0].push({ pq })
        } else {
          const availableForBox = available - titleGap
          if (availableForBox >= MIN_SPLIT_HEIGHT_MM) {
            pages[0].push({ pq, partialHeight: availableForBox })
            const bottomHeight = qH - availableForBox
            pages.push([{ pq, partialHeight: bottomHeight, isContinuation: true }])
            pageIdx = 1
          } else {
            pages.push([{ pq }])
            pageIdx = 1
          }
        }
      } else {
        const budget = page1MaxMm - fallbackPage1StartY
        const usedSoFar = pages[0].reduce((s, item) => s + qMm(item.pq.question.id), 0)
        const remaining = budget - usedSoFar
        if (need > remaining) {
          const availableForBox = remaining - titleGap
          if (availableForBox >= MIN_SPLIT_HEIGHT_MM) {
            pages[0].push({ pq, partialHeight: availableForBox })
            const bottomHeight = qH - availableForBox
            pages.push([{ pq, partialHeight: bottomHeight, isContinuation: true }])
            pageIdx = 1
          } else {
            pages.push([{ pq }])
            pageIdx = 1
          }
        } else {
          pages[0].push({ pq })
        }
      }
    } else {
      const usedOnPage = pages[pageIdx].reduce((s, item) => {
        const h = item.partialHeight ?? getH(item.pq.question.id)
        return s + (item.isContinuation ? 0 : getTH(item.pq.question.id) + SA.titleBoxGapMm) + h + SA.questionGapMm
      }, 0)
      const remaining = pageNMaxMm - usedOnPage

      if (need > remaining) {
        const availableForBox = remaining - titleGap
        if (availableForBox >= MIN_SPLIT_HEIGHT_MM) {
          pages[pageIdx].push({ pq, partialHeight: availableForBox })
          const bottomHeight = qH - availableForBox
          pages.push([{ pq, partialHeight: bottomHeight, isContinuation: true }])
          pageIdx++
        } else {
          pages.push([{ pq }])
          pageIdx++
        }
      } else {
        pages[pageIdx].push({ pq })
      }
    }
  }
  return pages
}

// ─── 子组件 ───────────────────────────────────────────────────────────────────

function CornerMarkers() {
  return (
    <>
      {[
        { top: mm(C.cornerMarker.offsetMm), left: mm(C.cornerMarker.offsetMm) },
        { top: mm(C.cornerMarker.offsetMm), right: mm(C.cornerMarker.offsetMm) },
        { bottom: mm(C.cornerMarker.offsetMm), left: mm(C.cornerMarker.offsetMm) },
        { bottom: mm(C.cornerMarker.offsetMm), right: mm(C.cornerMarker.offsetMm) },
      ].map((style, i) => (
        <div
          key={i}
          className="absolute [print-color-adjust:exact]"
          style={{
            width: mm(C.cornerMarker.sizeMm),
            height: mm(C.cornerMarker.sizeMm),
            backgroundColor: '#000000',
            ...style,
          }}
        />
      ))}
    </>
  )
}

function PageQr({ qrPayload }: { qrPayload: string | null }) {
  const qrSize = mm(C.qrCode.widthMm)
  return (
    <div
      className="absolute flex flex-col items-center justify-center"
      style={{ left: mm(C.qrCode.x), top: mm(C.qrCode.y), width: qrSize, height: qrSize }}
    >
      {qrPayload ? (
        <QRCodeSVG value={qrPayload} size={qrSize - 4} level="L" />
      ) : (
        <div className="border-2 border-dashed border-gray-300 w-full h-full flex items-center justify-center">
          <span className="text-xs text-gray-400 text-center leading-tight">
            二维码<br/>发布后生成
          </span>
        </div>
      )}
    </div>
  )
}

function StudentInfoArea({ paperTitle, totalScore }: { paperTitle: string; totalScore: number }) {
  return (
    <>
      <div className="absolute" style={{ left: mm(SI.x), top: mm(SI.titleY), width: mm(SI.widthMm) }}>
        <p style={{ fontSize: 10 }}>
          {paperTitle}　共 {totalScore} 分
        </p>
      </div>

      <div className="absolute" style={{ left: mm(SI.x), top: mm(SI.nameLabelY) }}>
        <span style={{ fontSize: 11 }}>姓名：</span>
        <span
          data-name-line
          className="inline-block border-b border-gray-500"
          style={{
            width: mm(NML.widthMm),
            height: mm(4),
            marginLeft: mm(1),
          }}
        />
      </div>

      <div className="absolute" style={{ left: mm(SI.x), top: mm(SI.numberLabelY) }}>
        <span style={{ fontSize: 11 }}>考号：</span>
        <span
          data-number-line
          className="inline-block border-b border-gray-500"
          style={{
            width: mm(NL.widthMm),
            height: mm(4),
            marginLeft: mm(1),
          }}
        />
      </div>
    </>
  )
}

function ChoiceGrid({ objectives }: { objectives: PaperQuestion[] }) {
  return (
    <>
      {objectives.map((pq, i) => {
        const parsed = parseChoiceContent(pq.question.content)
        return (
          <div
            key={pq.id}
            data-choice-question={pq.question.id}
            style={{ marginBottom: mm(3) }}
          >
            <div className="flex items-start" style={{ fontSize: 10 }}>
              <span
                className="shrink-0 text-gray-700"
                style={{ minWidth: mm(CA.questionNumberWidthMm) }}
              >
                {i + 1}. ({pq.score}分)
              </span>
              <div className="flex-1 min-w-0">
                <MathContent content={parsed.stem} />
              </div>
            </div>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(4, 1fr)',
                marginLeft: mm(CA.questionNumberWidthMm),
                marginTop: mm(1),
                gap: mm(2),
              }}
            >
              {(['A', 'B', 'C', 'D'] as const).map((opt) => (
                <div
                  key={opt}
                  className="flex items-center gap-1"
                  style={{ minWidth: 0 }}
                >
                  <span
                    data-choice-bubble={opt}
                    className="rounded-full border border-gray-700 flex items-center justify-center shrink-0"
                    style={{
                      width: mm(CA.bubbleDiameterMm),
                      height: mm(CA.bubbleDiameterMm),
                      fontSize: 9,
                    }}
                  >
                    {opt}
                  </span>
                  {parsed.options[opt] && (
                    <span className="min-w-0" style={{ fontSize: 9, lineHeight: 1.2 }}>
                      <MathContent content={parsed.options[opt]} inline />
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>
        )
      })}
    </>
  )
}

function FillBlankGrid({
  fillBlanks,
  blankLineWidths,
  onBlankDragStart,
  draggingBlankKey,
}: {
  fillBlanks: PaperQuestion[]
  blankLineWidths: Record<string, number>
  onBlankDragStart: (key: string, e: React.MouseEvent, width: number) => void
  draggingBlankKey: string | null
}) {
  return (
    <>
      {fillBlanks.map((pq, i) => {
        const blankCount = countBlanks(pq.question.content)
        const parts = pq.question.content.split(/___+/g)
        return (
          <div
            key={pq.id}
            data-fill-blank-question={pq.question.id}
            style={{ marginBottom: mm(3), fontSize: 10, lineHeight: '2', userSelect: draggingBlankKey ? 'none' : undefined }}
          >
            <span className="text-gray-700">{i + 1}. ({pq.score}分) </span>
            {parts.map((part, j) => (
              <Fragment key={j}>
                <MathContent content={part} inline />
                {j < blankCount && (
                  <span
                    data-fill-blank-line
                    data-fill-blank-index={j}
                    className="inline-block relative border-b border-gray-500 bg-gray-50"
                    style={{
                      width: mm(blankLineWidths[`${pq.question.id}:${j}`] ?? FB.lineWidthMm),
                      height: mm(FB.lineHeightMm),
                      verticalAlign: 'bottom',
                      margin: '0 2px',
                    }}
                  >
                    <span
                      className={`print:hidden absolute top-0 right-0 cursor-ew-resize select-none
                        transition-[width,background-color] duration-100
                        ${draggingBlankKey === `${pq.question.id}:${j}`
                          ? 'w-2 bg-blue-100 border-l border-blue-300'
                          : 'w-[4px] bg-gray-200 hover:w-2 hover:bg-blue-50 hover:border-l hover:border-blue-200'
                        }`}
                      style={{ bottom: 0 }}
                      onMouseDown={(e) => onBlankDragStart(`${pq.question.id}:${j}`, e, blankLineWidths[`${pq.question.id}:${j}`] ?? FB.lineWidthMm)}
                      title="拖动调整横线长度"
                    />
                  </span>
                )}
              </Fragment>
            ))}
          </div>
        )
      })}
    </>
  )
}

function PageFooter({ pageNum, totalPages }: { pageNum: number; totalPages: number }) {
  return (
    <div
      className="absolute text-center"
      style={{
        left: 0,
        right: 0,
        top: mm(FOOTER.yMm),
        fontSize: 9,
        color: '#888',
      }}
    >
      第 {pageNum} / {totalPages} 页
    </div>
  )
}

function SubjectiveQuestion({
  pq,
  index,
  height,
  onHeightChange,
  partialHeight,
  isContinuation,
  isDragging,
  onDragStart,
  onTitleMeasure,
}: {
  pq: PaperQuestion
  index: number
  height: number
  onHeightChange?: (qId: string, delta: number) => void
  partialHeight?: number
  isContinuation?: boolean
  isDragging: boolean
  onDragStart: (e: React.MouseEvent) => void
  onTitleMeasure?: (qId: string, pxHeight: number) => void
}) {
  const showControls = (!partialHeight || isContinuation) && !!onHeightChange
  const effectiveHeight = partialHeight ?? height
  const titleRef = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    if (!onTitleMeasure || isContinuation || !titleRef.current) return
    const el = titleRef.current
    const measure = () => onTitleMeasure(pq.question.id, el.offsetHeight)
    measure()
    const obs = new ResizeObserver(measure)
    obs.observe(el)
    return () => obs.disconnect()
  }, [pq.question.id, isContinuation, onTitleMeasure])

  return (
    <div data-subjective-q-pos={pq.question.id} style={{ marginBottom: mm(SA.questionGapMm), userSelect: isDragging ? 'none' : undefined }}>
      {!isContinuation && (
        <div ref={titleRef} className="flex items-start gap-2" style={{ marginBottom: mm(SA.titleBoxGapMm), minHeight: mm(SA.questionTitleHeightMm) }}>
          <span className="shrink-0 text-gray-700" style={{ fontSize: 11 }}>
            {index}. （{pq.score} 分）
          </span>
          <div className="flex-1 min-w-0" style={{ fontSize: 11 }}>
            <MathContent content={pq.question.content} />
          </div>
        </div>
      )}
      {isContinuation && (
        <div className="text-center text-gray-400 select-none" style={{ fontSize: 10, marginBottom: mm(1) }}>
          —— 接上页 ——
        </div>
      )}
      <div data-answer-box={pq.question.id} data-split-part={isContinuation ? 'bottom' : partialHeight ? 'top' : undefined} className="relative" style={{ height: mm(effectiveHeight), width: '100%' }}>
        <div className="absolute inset-0 border border-gray-500" />

        {/* +/- 按钮 */}
        {showControls && (
          <div className="print:hidden absolute -top-2 -right-2 flex gap-1 bg-white rounded shadow px-1 py-0.5 z-10">
            <button
              type="button"
              onClick={() => onHeightChange(pq.question.id, -HEIGHT_STEP)}
              className="w-6 h-6 flex items-center justify-center text-gray-600 hover:bg-gray-100 rounded"
              title={`减 ${HEIGHT_STEP}mm`}
            >
              <MinusOutlined style={{ fontSize: 10 }} />
            </button>
            <span className="text-[10px] leading-6 text-gray-500 select-none px-1">{height}mm</span>
            <button
              type="button"
              onClick={() => onHeightChange(pq.question.id, HEIGHT_STEP)}
              className="w-6 h-6 flex items-center justify-center text-gray-600 hover:bg-gray-100 rounded"
              title={`加 ${HEIGHT_STEP}mm`}
            >
              <PlusOutlined style={{ fontSize: 10 }} />
            </button>
          </div>
        )}

        {/* 拖动把手 */}
        {showControls && (
          <div
            className={`print:hidden absolute bottom-0 left-0 right-0 flex items-center justify-center select-none
              cursor-ns-resize transition-[height,background-color] duration-100
              ${isDragging
                ? 'h-2 bg-blue-100 border-t border-blue-300'
                : 'h-[5px] bg-gray-100 hover:bg-blue-50 hover:h-2 hover:border-t hover:border-blue-200'
              }`}
            onMouseDown={onDragStart}
            title="拖动调整答题框高度"
          >
            <span
              className="text-[8px] tracking-[4px] select-none"
              style={{ color: isDragging ? '#3b82f6' : '#d1d5db' }}
            >
              ⏤⏤⏤⏤⏤⏤⏤
            </span>
          </div>
        )}
      </div>
      {partialHeight && !isContinuation && (
        <div className="text-center text-gray-400 select-none" style={{ fontSize: 10, marginTop: mm(1) }}>
          —— 接下页 ——
        </div>
      )}
    </div>
  )
}

// ─── 主组件 ───────────────────────────────────────────────────────────────────

export default function AnswerSheetPage() {
  const { id: paperId } = useParams<{ id: string }>()
  const [paper, setPaper] = useState<Paper | null>(null)
  const [publishResult, setPublishResult] = useState<PublishResult | null>(null)
  const [loading, setLoading] = useState(true)
  const [publishing, setPublishing] = useState(false)
  const [subjectiveHeights, setSubjectiveHeights] = useState<Record<string, number>>({})
  const [questionTitleHeights, setQuestionTitleHeights] = useState<Record<string, number>>({})
  const [blankLineWidths, setBlankLineWidths] = useState<Record<string, number>>({})
  const [measuredSectionHeights, setMeasuredSectionHeights] = useState<Record<string, number>>({})
  const [measuredSubjTopMm, dispatchSubjTop] = useReducer(
    (prev: Record<string, number>, newPos: Record<string, number>) => {
      const same = Object.keys(newPos).length === Object.keys(prev).length &&
        Object.keys(newPos).every((k) => prev[k] === newPos[k])
      return same ? prev : newPos
    },
    {},
  )

  useEffect(() => {
    apiGet<Paper>(`/api/papers/${paperId}/detail`)
      .then((json) => {
        const p = json.data
        setPaper(p)
        const init: Record<string, number> = {}
        p.paperQuestions?.forEach((pq: PaperQuestion) => {
          if (!pq.isObjective) init[pq.question.id] = SA.fixedHeightMm
        })
        setSubjectiveHeights((prev) => ({ ...init, ...prev }))

        const initBlankWidths: Record<string, number> = {}
        p.paperQuestions?.forEach((pq: PaperQuestion) => {
          if (pq.question.questionType === 'FILL_IN_BLANK') {
            const blanks = countBlanks(pq.question.content)
            for (let b = 0; b < blanks; b++) {
              initBlankWidths[`${pq.question.id}:${b}`] = FB.lineWidthMm
            }
          }
        })
        setBlankLineWidths((prev) => ({ ...initBlankWidths, ...prev }))
      })
      .catch(() => message.error('加载试卷失败'))
      .finally(() => setLoading(false))
  }, [paperId])

  const getHeight = (qId: string) => subjectiveHeights[qId] ?? SA.fixedHeightMm

  const handleTitleMeasure = useCallback((qId: string, pxHeight: number) => {
    const mmHeight = Math.max(8, Math.round((pxHeight / MM) * 2) / 2)
    setQuestionTitleHeights((prev) => {
      if (prev[qId] === mmHeight) return prev
      return { ...prev, [qId]: mmHeight }
    })
  }, [])

  useEffect(() => {
    const sectionEls = document.querySelectorAll('[data-section-measure]')
    if (sectionEls.length === 0) return
    const obs = new ResizeObserver((entries) => {
      setMeasuredSectionHeights((prev) => {
        let next = prev
        for (const entry of entries) {
          const key = (entry.target as HTMLElement).dataset.sectionMeasure!
          const mmH = Math.round((entry.contentRect.height / MM) * 2) / 2
          if (next[key] !== mmH) {
            next = { ...next, [key]: mmH }
          }
        }
        return next
      })
    })
    for (const el of sectionEls) obs.observe(el)
    return () => obs.disconnect()
  })

  useLayoutEffect(() => {
    const page1El = document.querySelector('[data-answer-page="1"]')
    if (!page1El) return
    const pageRect = page1El.getBoundingClientRect()
    const qEls = page1El.querySelectorAll('[data-subjective-q-pos]')
    const newPos: Record<string, number> = {}
    for (const el of qEls) {
      const qId = (el as HTMLElement).dataset.subjectiveQPos!
      const rect = el.getBoundingClientRect()
      newPos[qId] = Math.round(((rect.top - pageRect.top) / MM) * 2) / 2
    }
    dispatchSubjTop(newPos)
  }, [paper, blankLineWidths, subjectiveHeights, questionTitleHeights, measuredSectionHeights])

  const dragRef = useRef<{ qId: string; startY: number; startH: number } | null>(null)
  const [dragQId, setDragQId] = useState<string | null>(null)
  const curDragH = useRef<number>(SA.fixedHeightMm)

  const handleHeightChange = useCallback((qId: string, delta: number) => {
    setSubjectiveHeights((prev) => {
      const cur = prev[qId] ?? SA.fixedHeightMm
      const next = Math.max(MIN_SUBJECTIVE_HEIGHT, Math.min(MAX_SUBJECTIVE_HEIGHT, cur + delta))
      if (publishResult && next !== cur) {
        setPublishResult(null)
        message.info('已调整高度，请重新发布试卷')
      }
      return { ...prev, [qId]: next }
    })
  }, [publishResult])

  const handleDragStart = (qId: string, e: React.MouseEvent, height: number) => {
    e.preventDefault()
    dragRef.current = { qId, startY: e.clientY, startH: height }
    curDragH.current = height
    setDragQId(qId)
  }

  useEffect(() => {
    if (!dragQId) return

    const onMove = (e: MouseEvent) => {
      const drag = dragRef.current
      if (!drag) return
      const deltaPx = e.clientY - drag.startY
      const target = Math.max(
        MIN_SUBJECTIVE_HEIGHT,
        Math.min(MAX_SUBJECTIVE_HEIGHT, drag.startH + deltaPx / MM),
      )
      const d = Math.round(target - curDragH.current)
      if (d !== 0) handleHeightChange(drag.qId, d)
    }

    const onUp = () => setDragQId(null)

    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
    return () => {
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', onUp)
    }
  }, [dragQId, handleHeightChange])

  const blankDragRef = useRef<{ key: string; startX: number; startW: number } | null>(null)
  const [draggingBlankKey, setDraggingBlankKey] = useState<string | null>(null)
  const curDragBlankW = useRef<number>(FB.lineWidthMm)

  const handleBlankWidthChange = useCallback((key: string, delta: number) => {
    setBlankLineWidths((prev) => {
      const cur = prev[key] ?? FB.lineWidthMm
      const next = Math.max(MIN_BLANK_LINE_WIDTH, Math.min(MAX_BLANK_LINE_WIDTH, cur + delta))
      if (publishResult && next !== cur) {
        setPublishResult(null)
        message.info('已调整横线长度，请重新发布试卷')
      }
      return { ...prev, [key]: next }
    })
  }, [publishResult])

  const handleBlankDragStart = useCallback((key: string, e: React.MouseEvent, width: number) => {
    e.preventDefault()
    blankDragRef.current = { key, startX: e.clientX, startW: width }
    curDragBlankW.current = width
    setDraggingBlankKey(key)
  }, [])

  useEffect(() => {
    if (!draggingBlankKey) return

    const onMove = (e: MouseEvent) => {
      const drag = blankDragRef.current
      if (!drag) return
      const deltaPx = e.clientX - drag.startX
      const target = Math.max(
        MIN_BLANK_LINE_WIDTH,
        Math.min(MAX_BLANK_LINE_WIDTH, drag.startW + deltaPx / MM),
      )
      const d = Math.round(target - curDragBlankW.current)
      if (d !== 0) {
        curDragBlankW.current += d
        handleBlankWidthChange(drag.key, d)
      }
    }

    const onUp = () => setDraggingBlankKey(null)

    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
    return () => {
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', onUp)
    }
  }, [draggingBlankKey, handleBlankWidthChange])

  const measureAnswerBoxes = useCallback((): Record<string, { page: number; region: { x: number; y: number; width: number; height: number } }> => {
    const result: Record<string, { page: number; region: { x: number; y: number; width: number; height: number } }> = {}
    const pageW = mm(C.page.widthMm)
    const pageH = mm(C.page.heightMm)
    const pageEls = document.querySelectorAll('[data-answer-page]')
    for (const pageEl of pageEls) {
      const pageNum = Number((pageEl as HTMLElement).dataset.answerPage)
      const pageRect = pageEl.getBoundingClientRect()
      const boxEls = pageEl.querySelectorAll('[data-answer-box]')
      for (const boxEl of boxEls) {
        const el = boxEl as HTMLElement
        const qId = el.dataset.answerBox!
        const splitPart = el.dataset.splitPart
        const key = splitPart ? `${qId}:${splitPart}` : qId
        const boxRect = boxEl.getBoundingClientRect()
        result[key] = {
          page: pageNum,
          region: {
            x: (boxRect.left - pageRect.left) / pageW,
            y: (boxRect.top - pageRect.top) / pageH,
            width: boxRect.width / pageW,
            height: boxRect.height / pageH,
          },
        }
      }
    }
    return result
  }, [])

  const measureChoiceBubbles = useCallback((): Record<string, { page: number; region: { x: number; y: number; width: number; height: number }; bubbles: Array<{ option: string; x: number; y: number; r: number }> }> => {
    const result: Record<string, { page: number; region: { x: number; y: number; width: number; height: number }; bubbles: Array<{ option: string; x: number; y: number; r: number }> }> = {}
    const pageW = mm(C.page.widthMm)
    const pageH = mm(C.page.heightMm)
    const minSide = Math.min(pageW, pageH)
    const pageEls = document.querySelectorAll('[data-answer-page]')
    for (const pageEl of pageEls) {
      const pageNum = Number((pageEl as HTMLElement).dataset.answerPage)
      const pageRect = pageEl.getBoundingClientRect()
      const qEls = pageEl.querySelectorAll('[data-choice-question]')
      for (const qEl of qEls) {
        const el = qEl as HTMLElement
        const qId = el.dataset.choiceQuestion!
        const qRect = el.getBoundingClientRect()
        const bubbles: Array<{ option: string; x: number; y: number; r: number }> = []
        const bEls = el.querySelectorAll('[data-choice-bubble]')
        for (const bEl of bEls) {
          const bubble = bEl as HTMLElement
          const opt = bubble.dataset.choiceBubble!
          const bRect = bubble.getBoundingClientRect()
          bubbles.push({
            option: opt,
            x: (bRect.left + bRect.width / 2 - pageRect.left) / pageW,
            y: (bRect.top + bRect.height / 2 - pageRect.top) / pageH,
            r: (bRect.width / 2) / minSide,
          })
        }
        result[qId] = {
          page: pageNum,
          region: {
            x: (qRect.left - pageRect.left) / pageW,
            y: (qRect.top - pageRect.top) / pageH,
            width: qRect.width / pageW,
            height: qRect.height / pageH,
          },
          bubbles,
        }
      }
    }
    return result
  }, [])

  const measureFillBlankRegions = useCallback((): Record<string, { page: number; region: { x: number; y: number; width: number; height: number }; blankIndex: number }[]> => {
    const result: Record<string, { page: number; region: { x: number; y: number; width: number; height: number }; blankIndex: number }[]> = {}
    const pageW = mm(C.page.widthMm)
    const pageH = mm(C.page.heightMm)
    const pageEls = document.querySelectorAll('[data-answer-page]')
    for (const pageEl of pageEls) {
      const pageNum = Number((pageEl as HTMLElement).dataset.answerPage)
      const pageRect = pageEl.getBoundingClientRect()
      const lineEls = pageEl.querySelectorAll('[data-fill-blank-line]')
      for (const lineEl of lineEls) {
        const el = lineEl as HTMLElement
        const qEl = el.closest('[data-fill-blank-question]')
        if (!qEl) continue
        const qId = (qEl as HTMLElement).dataset.fillBlankQuestion!
        const blankIdx = Number(el.dataset.fillBlankIndex!)
        const lineRect = el.getBoundingClientRect()
        if (!result[qId]) result[qId] = []
        result[qId].push({
          page: pageNum,
          region: {
            x: (lineRect.left - pageRect.left) / pageW,
            y: (lineRect.top - pageRect.top) / pageH,
            width: lineRect.width / pageW,
            height: lineRect.height / pageH,
          },
          blankIndex: blankIdx,
        })
      }
    }
    return result
  }, [])

  const measureStudentInfo = useCallback((): { nameLine: { page: number; region: { x: number; y: number; width: number; height: number } }; numberLine: { page: number; region: { x: number; y: number; width: number; height: number } } } | null => {
    const pageW = mm(C.page.widthMm)
    const pageH = mm(C.page.heightMm)
    const pageEl = document.querySelector('[data-answer-page="1"]')
    if (!pageEl) return null
    const pageRect = pageEl.getBoundingClientRect()
    const nameEl = pageEl.querySelector('[data-name-line]')
    const numberEl = pageEl.querySelector('[data-number-line]')
    if (!nameEl || !numberEl) return null
    const nameRect = nameEl.getBoundingClientRect()
    const numberRect = numberEl.getBoundingClientRect()
    const lineSpacing = numberRect.top - nameRect.top
    return {
      nameLine: {
        page: 1,
        region: {
          x: (nameRect.left - pageRect.left) / pageW,
          y: (nameRect.bottom - lineSpacing - pageRect.top) / pageH,
          width: nameRect.width / pageW,
          height: lineSpacing / pageH,
        },
      },
      numberLine: {
        page: 1,
        region: {
          x: (numberRect.left - pageRect.left) / pageW,
          y: (numberRect.bottom - lineSpacing - pageRect.top) / pageH,
          width: numberRect.width / pageW,
          height: lineSpacing / pageH,
        },
      },
    }
  }, [])

  useEffect(() => {
    if (dragQId) {
      curDragH.current = subjectiveHeights[dragQId] ?? SA.fixedHeightMm
    }
  }, [dragQId, subjectiveHeights])

  const handlePublish = async () => {
    setPublishing(true)
    try {
      const measuredSubjectiveRegions = measureAnswerBoxes()
      const measuredChoiceRegions = measureChoiceBubbles()
      const measuredFillBlankRegions = measureFillBlankRegions()
      const measuredStudentInfo = measureStudentInfo()
      const json = await apiPost<PublishResult>(`/api/papers/${paperId}/publish`, { subjectiveHeights, questionTitleHeights, measuredSubjectiveRegions, measuredChoiceRegions, measuredFillBlankRegions, measuredStudentInfo })
      setPublishResult(json.data)
      message.success(`试卷已发布，共 ${json.data.totalPages} 页答题卡`)
    } catch {
      // apiPost already shows message.error
    } finally {
      setPublishing(false)
    }
  }

  if (loading) return <div className="flex items-center justify-center h-64"><Spin /></div>
  if (!paper) return <div className="p-6 text-red-500">试卷不存在</div>

  const objectives = paper.paperQuestions.filter((q) => q.isObjective && q.question.questionType !== 'FILL_IN_BLANK').sort((a, b) => a.sortOrder - b.sortOrder)
  const fillBlanks = paper.paperQuestions.filter((q) => q.question.questionType === 'FILL_IN_BLANK').sort((a, b) => a.sortOrder - b.sortOrder)
  const subjectives = paper.paperQuestions.filter((q) => !q.isObjective).sort((a, b) => a.sortOrder - b.sortOrder)

  const sectionConfig = detectSections(paper.paperQuestions)
  const subjectivePages = paginate(objectives, fillBlanks, subjectives, subjectiveHeights, SA.fixedHeightMm, questionTitleHeights, measuredSectionHeights, measuredSubjTopMm)
  const totalPages = subjectivePages.length
  const qrPayload = publishResult?.qrPayload ?? null

  let globalSubjIndex = objectives.length + fillBlanks.length

  const sectionLabel = (type: SectionType) => {
    if (!sectionConfig.grouped) return null
    const s = sectionConfig.sections.find((sec) => sec.type === type)
    return s?.label ?? null
  }

  const subjectiveSectionLabel = sectionConfig.grouped
    ? (sectionConfig.sections.find((s) => s.type === 'subjective')?.label ?? '解答题')
    : null

  return (
    <div className="bg-gray-100 print:bg-white min-h-screen print:min-h-0">
      <div className="print:hidden sticky top-0 z-10 flex items-center gap-3 px-4 py-3 bg-white border-b shadow-sm">
        <span className="font-medium text-gray-700 truncate">{paper.title}</span>
        <div className="flex-1" />
        <span className="text-xs text-gray-400">共 {totalPages} 页 · 题目内容+涂卡区 · 考号/姓名手写 OCR</span>
        {!publishResult ? (
          <Button type="primary" loading={publishing} onClick={handlePublish}>
            发布试卷 &amp; 生成答题卡
          </Button>
        ) : (
          <>
            <span className="text-xs text-green-600 shrink-0">✓ 已发布</span>
            <Button onClick={() => { message.destroy(); setTimeout(() => window.print(), 100) }}>打印答题卡</Button>
          </>
        )}
      </div>

      <div className="py-6 print:py-0 space-y-4 print:space-y-0">
        {/* ── 第 1 页 ── */}
        <div
          data-answer-page="1"
          className="relative bg-white mx-auto shadow-lg print:shadow-none overflow-hidden"
          style={{
            width: mm(C.page.widthMm),
            minHeight: mm(C.page.heightMm),
            breakAfter: totalPages > 1 ? 'page' : 'auto',
            pageBreakAfter: totalPages > 1 ? 'always' : 'auto',
          }}
        >
          <CornerMarkers />
          <PageQr qrPayload={qrPayload} />
          <StudentInfoArea paperTitle={paper.title} totalScore={paper.totalScore} />

          <div
            style={{
              position: 'absolute',
              left: mm(C.margin.left),
              right: mm(C.margin.right),
              top: mm(CA.startY - SA.sectionTitleHeightMm),
            }}
          >
            {sectionConfig.sections.map((sec) => {
              if (sec.type === 'choice' && objectives.length > 0) {
                const label = sectionLabel('choice')
                return (
                  <div key="choice" style={{ marginBottom: mm(FB.gapAfterChoiceMm) }}>
                    {label && (
                      <p className="font-bold border-b border-gray-500" style={{ fontSize: 11, paddingBottom: mm(1) }}>
                        {label}（每题 {objectives[0]?.score ?? 0} 分，共 {objectives.length * (objectives[0]?.score ?? 0)} 分）
                      </p>
                    )}
                    <div data-section-measure="choice" style={{ marginTop: label ? mm(2) : 0 }}>
                      <ChoiceGrid objectives={objectives} />
                    </div>
                  </div>
                )
              }
              if (sec.type === 'fillBlank' && fillBlanks.length > 0) {
                const label = sectionLabel('fillBlank')
                return (
                  <div key="fillBlank" style={{ marginBottom: mm(FB.gapAfterChoiceMm) }}>
                    {label && (
                      <p className="font-bold border-b border-gray-500" style={{ fontSize: 11, paddingBottom: mm(1) }}>
                        {label}
                      </p>
                    )}
                    <div data-section-measure="fillBlank" style={{ marginTop: label ? mm(2) : 0 }}>
                      <FillBlankGrid
                        fillBlanks={fillBlanks}
                        blankLineWidths={blankLineWidths}
                        onBlankDragStart={handleBlankDragStart}
                        draggingBlankKey={draggingBlankKey}
                      />
                    </div>
                  </div>
                )
              }
              if (sec.type === 'subjective' && subjectivePages[0]?.length > 0) {
                const label = sectionLabel('subjective')
                return (
                  <div key="subjective">
                    {label && (
                      <p className="font-bold border-b border-gray-500" style={{ fontSize: 11, paddingBottom: mm(1), marginBottom: mm(2) }}>
                        {label}
                      </p>
                    )}
                    {subjectivePages[0].map((item) => {
                      if (!item.isContinuation) globalSubjIndex++
                      const qId = item.pq.question.id
                      return (
                        <SubjectiveQuestion
                          key={`${qId}-${item.isContinuation ? 'cont' : 'top'}`}
                          pq={item.pq}
                          index={globalSubjIndex}
                          height={getHeight(qId)}
                          onHeightChange={handleHeightChange}
                          partialHeight={item.partialHeight}
                          isContinuation={item.isContinuation}
                          isDragging={dragQId === qId}
                          onDragStart={(e) => handleDragStart(qId, e, getHeight(qId))}
                          onTitleMeasure={handleTitleMeasure}
                        />
                      )
                    })}
                  </div>
                )
              }
              return null
            })}
          </div>

          <PageFooter pageNum={1} totalPages={totalPages} />
        </div>

        {/* ── 续页 ── */}
        {subjectivePages.slice(1).map((pageItems, pageIdx) => {
          const pageNum = pageIdx + 2
          const isLast = pageNum === totalPages
          return (
            <div
              key={pageNum}
              data-answer-page={String(pageNum)}
              className="relative bg-white mx-auto shadow-lg print:shadow-none overflow-visible"
              style={{
                width: mm(C.page.widthMm),
                minHeight: mm(C.page.heightMm),
                breakAfter: isLast ? 'auto' : 'page',
                pageBreakAfter: isLast ? 'auto' : 'always',
              }}
            >
              <CornerMarkers />
              <div
                style={{
                  position: 'absolute',
                  top: mm(SA.continuePageStartYMm - SA.sectionTitleHeightMm),
                  left: mm(C.margin.left),
                  right: mm(C.margin.right),
                  bottom: mm(C.margin.bottom),
                }}
              >
                <p className="font-bold border-b border-gray-500" style={{ fontSize: 11, paddingBottom: mm(1), marginBottom: mm(2) }}>
                  {subjectiveSectionLabel ? `${subjectiveSectionLabel}（续）` : '解答题（续）'}
                </p>
                {pageItems.map((item) => {
                  if (!item.isContinuation) globalSubjIndex++
                  const qId = item.pq.question.id
                  return (
                    <SubjectiveQuestion
                      key={`${qId}-${item.isContinuation ? 'cont' : 'top'}`}
                      pq={item.pq}
                      index={globalSubjIndex}
                      height={getHeight(qId)}
                      onHeightChange={handleHeightChange}
                      partialHeight={item.partialHeight}
                      isContinuation={item.isContinuation}
                      isDragging={dragQId === qId}
                      onDragStart={(e) => handleDragStart(qId, e, getHeight(qId))}
                      onTitleMeasure={handleTitleMeasure}
                    />
                  )
                })}
              </div>
              <PageFooter pageNum={pageNum} totalPages={totalPages} />
            </div>
          )
        })}
      </div>
    </div>
  )
}
