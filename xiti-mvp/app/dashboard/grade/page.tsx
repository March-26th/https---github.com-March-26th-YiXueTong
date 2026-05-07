'use client'

import { useState, useEffect, useMemo, useRef, useCallback } from 'react'
import {
  Button, Upload, Steps, Table, Input,
  Tag, message, Spin, Alert, Collapse, Progress, Modal, Checkbox, Select,
} from 'antd'
import { InboxOutlined, CheckCircleOutlined, WarningOutlined, DeleteOutlined, HolderOutlined, ScanOutlined } from '@ant-design/icons'
import Image from 'next/image'
import { useRouter } from 'next/navigation'
import {
  DndContext, closestCenter, PointerSensor, useSensor, useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import {
  SortableContext, arrayMove, useSortable, rectSortingStrategy,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { apiGet, apiPost } from '@/lib/api/client'

const { Dragger } = Upload

interface RecognizedPaperInfo {
  paperId: string
  paperTitle: string
  studentCount: number
  batches: StudentBatch[]
}

interface OCRAnswer {
  questionId: string
  studentAnswer: string
  confidence: number
  needsReview: boolean
  regionImageBase64?: string
  page?: number
  blankIndex?: number
}

interface StudentBatch {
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
  cornerStatus?: 'ok' | 'fail'
}

interface RecognizeResult {
  batches: StudentBatch[]
  debugLogs: string[]
}

interface GradeResultItem {
  recordId: string
  studentName: string
  studentNumber: string
  totalScore: number
  fullScore: number
  hasReview: boolean
}

interface UploadItem {
  uid: string
  file: File
  previewUrl: string
}

interface Point { x: number; y: number }

type Quad = [Point, Point, Point, Point]

type RegionShape = { shape: 'rect'; x: number; y: number; width: number; height: number } | { shape: 'quad'; points: Quad }

interface PrescanImageInfo {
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
  regions: Array<{
    questionId: string
    sortOrder: number
    page: number
    region: RegionShape
  }>
  studentNumberRegion?: RegionShape
  studentNameRegion?: RegionShape
  qrRegion?: RegionShape
}

interface PaperQuestionForSelect {
  questionId: string
  sortOrder: number
  score: number
  isObjective: boolean
  question: { id: string; content: string; questionType: string }
}

const steps = ['批量上传答题卡', 'OCR 识别结果确认', '批改完成']

// ─── 图片叠层组件 ────────────────────────────────────────────────────────────

function drawRegionShape(
  ctx: CanvasRenderingContext2D,
  shape: RegionShape,
  offsetX: number,
  offsetY: number,
  scaleX: number,
  scaleY: number,
) {
  if (shape.shape === 'rect') {
    ctx.strokeRect(
      offsetX + shape.x * scaleX,
      offsetY + shape.y * scaleY,
      shape.width * scaleX,
      shape.height * scaleY,
    )
  } else {
    ctx.beginPath()
    for (let i = 0; i < 4; i++) {
      const px = offsetX + shape.points[i].x * scaleX
      const py = offsetY + shape.points[i].y * scaleY
      if (i === 0) ctx.moveTo(px, py)
      else ctx.lineTo(px, py)
    }
    ctx.closePath()
    ctx.stroke()
  }
}

function ImageOverlay({
  previewUrl,
  prescan,
  containerWidth,
  containerHeight,
}: {
  previewUrl: string
  prescan: PrescanImageInfo | undefined
  containerWidth: number
  containerHeight: number
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  const draw = useCallback((img: HTMLImageElement) => {
    const canvas = canvasRef.current
    if (!canvas || !prescan) return
    const cw = containerWidth
    const ch = containerHeight
    if (cw <= 0 || ch <= 0) return

    const imgAspect = img.naturalWidth / img.naturalHeight
    const containerAspect = cw / ch
    let renderW: number, renderH: number, offsetX: number, offsetY: number
    if (imgAspect > containerAspect) {
      renderW = cw
      renderH = cw / imgAspect
      offsetX = 0
      offsetY = (ch - renderH) / 2
    } else {
      renderH = ch
      renderW = ch * imgAspect
      offsetX = (cw - renderW) / 2
      offsetY = 0
    }

    const scaleX = renderW / prescan.imgWidth
    const scaleY = renderH / prescan.imgHeight
    const dpr = window.devicePixelRatio || 1
    canvas.width = cw * dpr
    canvas.height = ch * dpr
    canvas.style.width = `${cw}px`
    canvas.style.height = `${ch}px`
    const ctx = canvas.getContext('2d')!
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, cw, ch)

    const corners = prescan.cornerOk
      ? prescan.detectedCorners!
      : (prescan.expectedCorners ?? [])

    // 角标红色十字
    ctx.strokeStyle = 'rgba(255,0,0,0.9)'
    ctx.lineWidth = 1.5
    for (const corner of corners) {
      const cx = offsetX + corner.x * scaleX
      const cy = offsetY + corner.y * scaleY
      const len = 8
      ctx.beginPath()
      ctx.moveTo(cx - len, cy)
      ctx.lineTo(cx + len, cy)
      ctx.moveTo(cx, cy - len)
      ctx.lineTo(cx, cy + len)
      ctx.stroke()

      ctx.beginPath()
      ctx.arc(cx, cy, 3, 0, Math.PI * 2)
      ctx.fillStyle = 'rgba(255,0,0,0.7)'
      ctx.fill()
    }

    // 区域红色框
    ctx.strokeStyle = 'rgba(255,0,0,0.35)'
    ctx.lineWidth = 1
    for (const r of prescan.regions) {
      drawRegionShape(ctx, r.region, offsetX, offsetY, scaleX, scaleY)
    }

    // 学生考号区（蓝色虚线框）
    if (prescan.studentNumberRegion) {
      ctx.strokeStyle = 'rgba(0,100,255,0.6)'
      ctx.lineWidth = 2
      ctx.setLineDash([5, 3])
      drawRegionShape(ctx, prescan.studentNumberRegion, offsetX, offsetY, scaleX, scaleY)
      ctx.setLineDash([])
    }

    if (prescan.studentNameRegion) {
      ctx.strokeStyle = 'rgba(0,150,255,0.6)'
      ctx.lineWidth = 2
      ctx.setLineDash([5, 3])
      drawRegionShape(ctx, prescan.studentNameRegion, offsetX, offsetY, scaleX, scaleY)
      ctx.setLineDash([])
    }

    // 二维码区（绿色虚线框）
    if (prescan.qrRegion) {
      ctx.strokeStyle = 'rgba(0,180,0,0.6)'
      ctx.lineWidth = 2
      ctx.setLineDash([5, 3])
      drawRegionShape(ctx, prescan.qrRegion, offsetX, offsetY, scaleX, scaleY)
      ctx.setLineDash([])
    }
  }, [prescan, containerWidth, containerHeight])

  useEffect(() => {
    if (!prescan) return
    const img = new window.Image()
    img.src = previewUrl
    img.onload = () => draw(img)
  }, [prescan, previewUrl, containerWidth, containerHeight, draw])

  return (
    <canvas
      ref={canvasRef}
      className="absolute inset-0 pointer-events-none z-10"
    />
  )
}

// ─── 可拖拽的图片卡片 ────────────────────────────────────────────────────────

function SortableImageCard({
  item,
  index,
  prescan,
  onRemove,
}: {
  item: UploadItem
  index: number
  prescan: PrescanImageInfo | undefined
  onRemove: () => void
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: item.uid })
  const containerRef = useRef<HTMLDivElement>(null)
  const [containerSize, setContainerSize] = useState({ w: 0, h: 0 })

  useEffect(() => {
    if (!containerRef.current) return
    const obs = new ResizeObserver((entries) => {
      for (const entry of entries) {
        setContainerSize({
          w: Math.round(entry.contentRect.width),
          h: Math.round(entry.contentRect.height),
        })
      }
    })
    obs.observe(containerRef.current)
    return () => obs.disconnect()
  }, [])

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  }

  return (
    <div
      ref={setNodeRef}
      style={style}
      className="relative border border-gray-200 rounded-lg bg-white overflow-hidden shadow-sm hover:shadow-md transition-shadow"
    >
      <div ref={containerRef} className="relative w-full aspect-[3/4] bg-gray-50">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={item.previewUrl} alt={item.file.name} className="w-full h-full object-contain" />
        {prescan && containerSize.w > 0 && (
          <ImageOverlay
            previewUrl={item.previewUrl}
            prescan={prescan}
            containerWidth={containerSize.w}
            containerHeight={containerSize.h}
          />
        )}
        <div className="absolute top-1 left-1 bg-blue-600 text-white text-xs rounded-full w-6 h-6 flex items-center justify-center font-semibold z-20">
          {index + 1}
        </div>
        <button
          type="button"
          {...attributes}
          {...listeners}
          className="absolute top-1 right-8 bg-white/90 rounded p-1 cursor-grab active:cursor-grabbing hover:bg-gray-100 z-20"
          title="拖拽调整顺序"
        >
          <HolderOutlined />
        </button>
        <button
          type="button"
          onClick={onRemove}
          className="absolute top-1 right-1 bg-white/90 rounded p-1 text-red-500 hover:bg-red-50 z-20"
          title="移除"
        >
          <DeleteOutlined />
        </button>
      </div>
      <div className="px-2 py-1 text-xs text-gray-600 truncate border-t flex items-center gap-2" title={item.file.name}>
        <span className="truncate flex-1">{item.file.name}</span>
        {prescan && (
          <>
            {!prescan.qrOk && <Tag color="warning" className="!m-0 !text-[10px] !leading-tight !px-1">无QR</Tag>}
            {!prescan.cornerOk && <Tag color="error" className="!m-0 !text-[10px] !leading-tight !px-1">角标异常</Tag>}
            {prescan.qrOk && prescan.cornerOk && <Tag color="success" className="!m-0 !text-[10px] !leading-tight !px-1">✓</Tag>}
          </>
        )}
      </div>
    </div>
  )
}

// ─── 主组件 ───────────────────────────────────────────────────────────────────

export default function GradePage() {
  const router = useRouter()
  const [current, setCurrent] = useState(0)
  const [items, setItems] = useState<UploadItem[]>([])
  const [prescanMap, setPrescanMap] = useState<Record<string, PrescanImageInfo>>({})
  const [prescanning, setPrescanning] = useState(false)
  const [recognizing, setRecognizing] = useState(false)
  const [batches, setBatches] = useState<StudentBatch[]>([])
  const [edits, setEdits] = useState<Record<number, Record<string, string>>>({})
  const [metaEdits, setMetaEdits] = useState<Record<number, { name?: string; number?: string }>>({})
  const [submitting, setSubmitting] = useState(false)
  const [results, setResults] = useState<GradeResultItem[]>([])
  const [recognizedPapers, setRecognizedPapers] = useState<RecognizedPaperInfo[]>([])
  const [activePaperIdx, setActivePaperIdx] = useState(0)
  const [prescanProgress, setPrescanProgress] = useState<{ processed: number; total: number } | null>(null)
  const [paperList, setPaperList] = useState<Array<{ id: string; title: string }>>([])
  const [selectedPaperId, setSelectedPaperId] = useState<string | undefined>(undefined)
  const [questionSelectOpen, setQuestionSelectOpen] = useState(false)
  const [paperQuestions, setPaperQuestions] = useState<PaperQuestionForSelect[]>([])
  const [selectedQuestionIds, setSelectedQuestionIds] = useState<string[]>([])
  const [loadingQuestions, setLoadingQuestions] = useState(false)

  const [demoLoading, setDemoLoading] = useState(false)

  const isDemoMode = typeof window !== 'undefined' && process.env.NEXT_PUBLIC_DEMO_REPLAY_MODE === 'true'

  const handleLoadDemo = async () => {
    setDemoLoading(true)
    try {
      const res = await apiGet<{ id: string; studentName: string; studentNumber: string; totalScore: number; fullScore: number; hasReview: boolean }[]>('/api/demo?type=records')
      const demoRecords = res.data
      if (!demoRecords || demoRecords.length === 0) {
        message.warning('暂无演示数据，请先运行 seed 脚本')
        return
      }
      const results: GradeResultItem[] = demoRecords.map((r) => ({
        recordId: r.id,
        studentName: r.studentName,
        studentNumber: r.studentNumber ?? '',
        totalScore: r.totalScore,
        fullScore: r.fullScore,
        hasReview: (r as Record<string, unknown>).hasReview as boolean ?? false,
      }))
      setResults(results)
      setCurrent(2)
      message.success(`已加载 ${results.length} 条演示答卷`)
    } catch (e) {
      message.error(e instanceof Error ? e.message : '加载演示数据失败')
    } finally {
      setDemoLoading(false)
    }
  }

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }))

  useEffect(() => {
    return () => {
      items.forEach((it) => URL.revokeObjectURL(it.previewUrl))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    fetch('/api/papers')
      .then((r) => r.json())
      .then((d) => {
        const list = d.data?.papers ?? d.data ?? []
        setPaperList(Array.isArray(list) ? list.map((p: any) => ({ id: p.id, title: p.title })) : [])
      })
      .catch(() => {})
  }, [])

  const addFiles = (files: File[]) => {
    const newItems: UploadItem[] = files.map((f) => ({
      uid: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      file: f,
      previewUrl: URL.createObjectURL(f),
    }))
    setItems((prev) => [...prev, ...newItems])
    setPrescanMap({})
  }

  const removeItem = (uid: string) => {
    setItems((prev) => {
      const target = prev.find((p) => p.uid === uid)
      if (target) URL.revokeObjectURL(target.previewUrl)
      return prev.filter((p) => p.uid !== uid)
    })
    setPrescanMap((prev) => {
      const next = { ...prev }
      delete next[uid]
      return next
    })
  }

  const clearAll = () => {
    items.forEach((it) => URL.revokeObjectURL(it.previewUrl))
    setItems([])
    setPrescanMap({})
  }

  const sortByFilename = () => {
    setItems((prev) => [...prev].sort((a, b) =>
      a.file.name.localeCompare(b.file.name, undefined, { numeric: true, sensitivity: 'base' }),
    ))
  }

  const handleDragEnd = (e: DragEndEvent) => {
    const { active, over } = e
    if (!over || active.id === over.id) return
    setItems((prev) => {
      const oldIdx = prev.findIndex((p) => p.uid === active.id)
      const newIdx = prev.findIndex((p) => p.uid === over.id)
      if (oldIdx === -1 || newIdx === -1) return prev
      return arrayMove(prev, oldIdx, newIdx)
    })
  }

  const itemIds = useMemo(() => items.map((i) => i.uid), [items])

  const handlePrescan = async () => {
    if (items.length === 0) { message.warning('请上传答题卡图片'); return }
    setPrescanning(true)
    setPrescanProgress({ processed: 0, total: items.length })
    try {
      const form = new FormData()
      for (const it of items) {
        form.append('images', it.file)
      }
      if (selectedPaperId) {
        form.append('paperId', selectedPaperId)
      }

      const res = await fetch('/api/ocr/prescan', { method: 'POST', body: form })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        throw new Error(data.error ?? `预扫描失败 (${res.status})`)
      }

      const reader = res.body!.getReader()
      const decoder = new TextDecoder()
      let buffer = ''
      let finalDebugLogs: string[] = []
      let qrOkCount = 0
      let cornerOkCount = 0
      let totalProcessed = 0
      const collectedMap: Record<string, PrescanImageInfo> = {}

      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        buffer += decoder.decode(value, { stream: true })
        const lines = buffer.split('\n')
        buffer = lines.pop() || ''
        for (const line of lines) {
          if (!line.trim()) continue
          try {
            const data = JSON.parse(line)
            if (data.done) {
              finalDebugLogs = data.debugLogs ?? []
            } else if (data.info) {
              const info = data.info as PrescanImageInfo
              totalProcessed++
              if (info.qrOk) qrOkCount++
              if (info.cornerOk) cornerOkCount++
              const uid = items[info.index]?.uid
              if (uid) {
                collectedMap[uid] = info
                setPrescanMap((prev) => ({ ...prev, [uid]: info }))
              }
              setPrescanProgress((prev) => prev ? { ...prev, processed: totalProcessed } : null)
            }
          } catch {
            // skip malformed lines
          }
        }
      }

      message.success(
        `预扫描完成: QR ${qrOkCount}/${totalProcessed}, 角标 ${cornerOkCount}/${totalProcessed}`
      )
      if (finalDebugLogs.length > 0) {
        console.log('[PRESCAN 调试日志]', finalDebugLogs)
      }
    } catch (e) {
      message.error(e instanceof Error ? e.message : '预扫描失败')
    } finally {
      setPrescanning(false)
      setPrescanProgress(null)
    }
  }

  const handleOpenQuestionSelect = async () => {
    if (items.length === 0) { message.warning('请上传答题卡图片'); return }

    const paperIds = new Set<string>()
    for (const info of Object.values(prescanMap)) {
      if (info.paperId) paperIds.add(info.paperId)
    }

    if (paperIds.size === 0) {
      message.warning('请先点击"预扫描"以识别试卷，然后再选择题目')
      return
    }

    setLoadingQuestions(true)
    setQuestionSelectOpen(true)
    try {
      const firstPaperId = Array.from(paperIds)[0]
      const paperJson = await apiGet<{ paperQuestions: PaperQuestionForSelect[] }>(`/api/papers/${firstPaperId}/detail`)
      const paper = paperJson.data
      const pqs: PaperQuestionForSelect[] = paper.paperQuestions ?? []
      setPaperQuestions(pqs)
      setSelectedQuestionIds(pqs.map((pq: PaperQuestionForSelect) => pq.questionId))
    } catch (e) {
      message.error(e instanceof Error ? e.message : '获取试卷题目失败')
      setQuestionSelectOpen(false)
    } finally {
      setLoadingQuestions(false)
    }
  }

  const handleRecognize = async () => {
    setQuestionSelectOpen(false)
    if (items.length === 0) { message.warning('请上传答题卡图片'); return }

    setRecognizing(true)
    const form = new FormData()
    for (const it of items) {
      form.append('images', it.file)
    }
    if (selectedQuestionIds.length > 0) {
      form.append('questionIds', selectedQuestionIds.join(','))
    }

    try {
      const ocrJson = await apiPost<RecognizeResult & { recognizedPapers?: RecognizedPaperInfo[] }>('/api/ocr/recognize', form)
      const r = ocrJson.data
      
      if (r.recognizedPapers && r.recognizedPapers.length > 0) {
        setRecognizedPapers(r.recognizedPapers)
        setActivePaperIdx(0)
      }

      if (r.debugLogs && r.debugLogs.length > 0) {
        console.log('[OCR 调试日志]', r.debugLogs)
        const paperSummary = r.recognizedPapers
          ? r.recognizedPapers.map(p => `${p.paperTitle}(${p.studentCount}人)`).join('、')
          : ''
        message.info({
          content: (
            <div>
              <p>识别完成，共 {r.batches.length} 位学生{paperSummary ? `，涉及试卷：${paperSummary}` : ''}</p>
              <details>
                <summary className="cursor-pointer text-blue-600">查看调试日志 ({r.debugLogs.length} 条)</summary>
                <pre className="mt-2 p-2 bg-gray-100 rounded text-xs max-h-60 overflow-auto whitespace-pre-wrap">
                  {r.debugLogs.join('\n')}
                </pre>
              </details>
            </div>
          ),
          duration: 10,
        })
      }
      
      setBatches(r.batches)
      setEdits({})
      setMetaEdits({})
      setCurrent(1)
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'OCR 识别失败')
    } finally {
      setRecognizing(false)
    }
  }

  const handleGrade = async () => {
    setSubmitting(true)
    try {
      const payloadBatches = batches.map((b, idx) => {
        const meta = metaEdits[idx] ?? {}
        const batchEdits = edits[idx] ?? {}
        return {
          paperId: b.paperId,
          imageUrls: b.imageUrls,
          studentNumber: meta.number ?? b.studentNumber,
          studentName: meta.name ?? b.studentName,
          studentId: b.studentId,
          answers: b.answers.map((a) => ({
            questionId: a.questionId,
            studentAnswer: batchEdits[a.questionId] ?? a.studentAnswer,
            needsReview: a.needsReview,
            regionImageBase64: a.regionImageBase64,
            blankIndex: a.blankIndex,
          })),
        }
      })
      const gradeJson = await apiPost<{ results: GradeResultItem[] }>('/api/ai/grade', { batches: payloadBatches })
      setResults(gradeJson.data.results)
      setCurrent(2)
    } catch {
      // apiPost already shows message.error
    } finally {
      setSubmitting(false)
    }
  }

  const hasPrescan = Object.keys(prescanMap).length > 0

  return (
    <div className="p-6 max-w-5xl">
      <h1 className="text-xl font-bold mb-6 text-gray-800">答题卡批改</h1>
      <Steps current={current} items={steps.map((t) => ({ title: t }))} className="mb-8" />

      {/* Step 0 */}
      {current === 0 && (
        <div className="space-y-4">
          {recognizedPapers.length > 0 && (
            <Alert
              type="info"
              showIcon
              message="试卷自动识别"
              description={
                recognizedPapers.length === 1
                  ? `当前答题卡属于试卷：${recognizedPapers[0].paperTitle}（${recognizedPapers[0].studentCount} 位学生）`
                  : `自动识别到 ${recognizedPapers.length} 份试卷：${recognizedPapers.map(p => `${p.paperTitle}(${p.studentCount}人)`).join('、')}`
              }
            />
          )}

          {hasPrescan && (
            <Alert
              type="info"
              showIcon
              title="视检说明"
              description={
                <ul className="list-disc pl-5 text-sm space-y-1">
                  <li>图片上<b>红色十字</b>标出角标中心位置（角标异常时显示预期位置）</li>
                  <li><b>红色半透明框</b>标出各题裁切范围（仅第1页）</li>
                  <li>图片下方显示角标和二维码检测状态</li>
                </ul>
              }
            />
          )}

          <Alert
            type="info"
            showIcon
            title="上传规则"
            description={
              <ul className="list-disc pl-5 text-sm space-y-1">
                <li>系统会自动从答题卡首页的二维码识别试卷，<b>无需手动选择</b></li>
                <li>若二维码无法识别，可在下方手动指定试卷</li>
                <li>支持混入多份试卷的答题卡，系统会自动按试卷分组</li>
                <li>一次性上传所有学生的所有页面，之后在下方网格中<b>拖拽调整顺序</b></li>
                <li>最终顺序需满足：每位学生的<b>带二维码首页</b>排在最前，后续页紧随其后</li>
                <li>系统按顺序扫描：遇二维码 = 新学生，无二维码 = 追加到当前学生</li>
                <li>首页考号和姓名由 OCR 自动识别，如识别不准可在下一步修正</li>
              </ul>
            }
          />

          {paperList.length > 0 && (
            <div className="flex items-center gap-2">
              <span className="text-sm text-gray-500">手动指定试卷（二维码识别失败时使用）：</span>
              <Select
                allowClear
                placeholder="自动识别"
                value={selectedPaperId}
                onChange={setSelectedPaperId}
                style={{ minWidth: 200 }}
                options={paperList.map((p) => ({ value: p.id, label: p.title }))}
              />
            </div>
          )}

          {items.length === 0 ? (
            <Dragger
              accept="image/*"
              multiple
              showUploadList={false}
              beforeUpload={(file, fileList) => {
                if (file === fileList[fileList.length - 1]) {
                  addFiles(fileList as unknown as File[])
                }
                return false
              }}
            >
              <p className="ant-upload-drag-icon"><InboxOutlined /></p>
              <p className="ant-upload-text">点击或拖拽一次性上传所有答题卡图片</p>
              <p className="ant-upload-hint">支持 JPG / PNG · 上传后可在下方网格中拖拽调整顺序</p>
            </Dragger>
          ) : (
            <>
              <div className="flex items-center justify-between">
                <span className="text-sm text-gray-600">
                  已上传 {items.length} 张 · 拖拽图片或右上角手柄可调整顺序
                </span>
                <div className="flex gap-2">
                  <Upload
                    accept="image/*"
                    multiple
                    showUploadList={false}
                    beforeUpload={(file, fileList) => {
                      if (file === fileList[fileList.length - 1]) {
                        addFiles(fileList as unknown as File[])
                      }
                      return false
                    }}
                  >
                    <Button size="small">继续添加</Button>
                  </Upload>
                  <Button size="small" onClick={sortByFilename}>按文件名排序</Button>
                  <Button
                    size="small"
                    icon={<ScanOutlined />}
                    loading={prescanning}
                    onClick={handlePrescan}
                  >
                    预扫描
                  </Button>
                  <Button size="small" danger onClick={clearAll}>清空</Button>
                </div>
              </div>

              {prescanProgress && (
                <div className="mb-3">
                  <Progress
                    percent={Math.round((prescanProgress.processed / prescanProgress.total) * 100)}
                    format={() => `${prescanProgress.processed} / ${prescanProgress.total}`}
                    status="active"
                  />
                </div>
              )}

              <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
                <SortableContext items={itemIds} strategy={rectSortingStrategy}>
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3">
                    {items.map((it, i) => (
                      <SortableImageCard
                        key={it.uid}
                        item={it}
                        index={i}
                        prescan={prescanMap[it.uid]}
                        onRemove={() => removeItem(it.uid)}
                      />
                    ))}
                  </div>
                </SortableContext>
              </DndContext>
            </>
          )}

          <Button
            type="primary"
            size="large"
            loading={recognizing}
            onClick={handleOpenQuestionSelect}
            disabled={!items.length}
          >
            开始识别（按当前顺序 · 共 {items.length} 张）
          </Button>
          {isDemoMode && (
            <Button
              size="large"
              loading={demoLoading}
              onClick={handleLoadDemo}
              icon={<CheckCircleOutlined />}
            >
              加载示例答卷（演示模式）
            </Button>
          )}
        </div>
      )}

      {/* Step 1 */}
      {current === 1 && (
        <div className="space-y-4">
          <Alert
            type="info"
            showIcon
            title={`共识别出 ${batches.length} 位学生`}
            description={
              recognizedPapers.length > 1
                ? `涉及 ${recognizedPapers.length} 份试卷：${recognizedPapers.map(p => `${p.paperTitle}(${p.studentCount}人)`).join('、')}。请逐一确认。`
                : '每位学生的姓名、考号、识别答案均可在下方修改。点击提交将一次性批改全部学生。'
            }
          />

          {recognizedPapers.length > 1 && (
            <div className="flex gap-2 flex-wrap">
              {recognizedPapers.map((p, i) => (
                <Button
                  key={p.paperId}
                  type={activePaperIdx === i ? 'primary' : 'default'}
                  onClick={() => setActivePaperIdx(i)}
                >
                  {p.paperTitle}（{p.studentCount} 人）
                </Button>
              ))}
              <Button
                type={activePaperIdx === -1 ? 'primary' : 'default'}
                onClick={() => setActivePaperIdx(-1)}
              >
                全部学生（{batches.length} 人）
              </Button>
            </div>
          )}

          <Collapse
            defaultActiveKey={batches.map((_, i) => String(i))}
            items={batches
              .map((batch, idx) => ({ batch, idx }))
              .filter(({ batch }) => {
                if (activePaperIdx === -1) return true
                if (recognizedPapers[activePaperIdx]) {
                  return batch.paperId === recognizedPapers[activePaperIdx].paperId
                }
                return true
              })
              .map(({ batch, idx }) => {
                const missing: number[] = []
                for (let p = 1; p <= batch.totalPages; p++) {
                  if (!batch.pagesProvided.includes(p)) missing.push(p)
                }
                const meta = metaEdits[idx] ?? {}
                const currentName = meta.name ?? batch.studentName
                const currentNumber = meta.number ?? batch.studentNumber

                return {
                  key: String(idx),
                  label: (
                    <span className="flex items-center gap-3 flex-wrap">
                      <Tag color="blue">#{idx + 1}</Tag>
                      {recognizedPapers.length > 1 && (
                        <Tag color="purple">{recognizedPapers.find(p => p.paperId === batch.paperId)?.paperTitle}</Tag>
                      )}
                      <span className="font-medium">{currentName}</span>
                      <span className="text-gray-500 text-sm">考号 {currentNumber || '—'}</span>
                      {!batch.studentNumberConfident && (
                        <Tag icon={<WarningOutlined />} color="warning">考号识别存疑</Tag>
                      )}
                      {!batch.studentNameConfident && (
                        <Tag icon={<WarningOutlined />} color="warning">姓名识别存疑</Tag>
                      )}
                      {!batch.studentId && (
                        <Tag color="default">未匹配档案</Tag>
                      )}
                      {missing.length > 0 && (
                        <Tag color="error">缺第 {missing.join('、')} 页</Tag>
                      )}
                      {batch.cornerStatus === 'fail' && (
                        <Tag icon={<WarningOutlined />} color="error">角标未完整检测</Tag>
                      )}
                    </span>
                  ),
                  children: (
                    <div className="space-y-3">
                      <div className="flex gap-3 items-center flex-wrap">
                        <label className="text-sm w-16 shrink-0">姓名</label>
                        <Input
                          value={currentName}
                          onChange={(e) =>
                            setMetaEdits((prev) => ({ ...prev, [idx]: { ...prev[idx], name: e.target.value } }))
                          }
                          style={{ width: 180 }}
                        />
                        {batch.studentNameImageBase64 && (
                          <>
                            <span className="text-xs text-gray-500">姓名原图：</span>
                            <Image
                              src={batch.studentNameImageBase64}
                              alt="student name"
                              width={160} height={28}
                              className="border rounded object-contain"
                            />
                          </>
                        )}
                      </div>
                      <div className="flex gap-3 items-center flex-wrap">
                        <label className="text-sm w-16 shrink-0">考号</label>
                        <Input
                          value={currentNumber}
                          onChange={(e) =>
                            setMetaEdits((prev) => ({ ...prev, [idx]: { ...prev[idx], number: e.target.value } }))
                          }
                          style={{ width: 180 }}
                        />
                        {batch.studentNumberImageBase64 && (
                          <>
                            <span className="text-xs text-gray-500">考号原图：</span>
                            <Image
                              src={batch.studentNumberImageBase64}
                              alt="student number"
                              width={160} height={28}
                              className="border rounded object-contain"
                            />
                          </>
                        )}
                      </div>
                      <Table
                        rowKey="questionId"
                        size="small"
                        dataSource={batch.answers}
                        pagination={false}
                        rowClassName={(r) => r.needsReview ? 'bg-yellow-50' : ''}
                        columns={[
                          { title: '页', width: 50, render: (_: unknown, r: OCRAnswer) => r.page ?? '-' },
                          {
                            title: '区域',
                            width: 80,
                            render: (_: unknown, r: OCRAnswer) =>
                              r.regionImageBase64 ? (
                                <Image src={r.regionImageBase64} alt="region" width={60} height={40}
                                  className="object-contain border rounded" />
                              ) : null,
                          },
                          {
                            title: '识别答案',
                            render: (_: unknown, r: OCRAnswer) => (
                              <Input.TextArea
                                rows={2}
                                defaultValue={r.studentAnswer}
                                onChange={(e) =>
                                  setEdits((prev) => ({
                                    ...prev,
                                    [idx]: { ...(prev[idx] ?? {}), [r.questionId]: e.target.value },
                                  }))
                                }
                              />
                            ),
                          },
                          {
                            title: '置信度',
                            width: 90,
                            render: (_: unknown, r: OCRAnswer) => (
                              <Tag color={r.confidence > 0.8 ? 'green' : r.confidence > 0.5 ? 'orange' : 'red'}>
                                {(r.confidence * 100).toFixed(0)}%
                              </Tag>
                            ),
                          },
                          {
                            title: '状态',
                            width: 80,
                            render: (_: unknown, r: OCRAnswer) =>
                              r.needsReview
                                ? <Tag icon={<WarningOutlined />} color="warning">待复核</Tag>
                                : <Tag icon={<CheckCircleOutlined />} color="success">正常</Tag>,
                          },
                        ]}
                      />
                    </div>
                  ),
                }
              })}
          />

          <div className="flex gap-3">
            <Button onClick={() => setCurrent(0)}>重新上传</Button>
            <Button type="primary" loading={submitting} onClick={handleGrade}>
              提交批改（{batches.length} 位学生）
            </Button>
          </div>
        </div>
      )}

      {/* Step 2 */}
      {current === 2 && results.length > 0 && (
        <div className="space-y-4">
          <div className="bg-white border rounded-xl p-6 text-center space-y-2">
            <CheckCircleOutlined className="text-5xl text-green-500" />
            <h2 className="text-lg font-bold text-gray-800">批改完成 · 共 {results.length} 份</h2>
          </div>
          <Table
            rowKey="recordId"
            dataSource={results}
            pagination={false}
            columns={[
              { title: '学生', render: (_, r: GradeResultItem) => `${r.studentName}${r.studentNumber ? `（${r.studentNumber}）` : ''}` },
              { title: '得分', render: (_, r: GradeResultItem) => <b className="text-blue-600">{r.totalScore} / {r.fullScore}</b> },
              { title: '状态', render: (_, r: GradeResultItem) => r.hasReview ? <Tag color="warning">待复核</Tag> : <Tag color="success">已定稿</Tag> },
              {
                title: '操作',
                render: (_, r: GradeResultItem) => (
                  <Button size="small" onClick={() => router.push(`/dashboard/records/${r.recordId}`)}>
                    查看详情
                  </Button>
                ),
              },
            ]}
          />
          <div className="flex gap-3">
            <Button onClick={() => {
              setCurrent(0); setBatches([]); clearAll(); setResults([])
              setEdits({}); setMetaEdits({})
            }}>
              继续批改下一批
            </Button>
            <Button type="primary" onClick={() => router.push('/dashboard/records')}>
              前往成绩列表
            </Button>
          </div>
        </div>
      )}

      {recognizing && (
        <div className="fixed inset-0 bg-black/30 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl p-8 flex flex-col items-center gap-4">
            <Spin size="large" />
            <p className="text-gray-600">正在识别答题卡，请稍候…</p>
          </div>
        </div>
      )}

      <Modal
        title="选择要识别/批改的题目"
        open={questionSelectOpen}
        onCancel={() => setQuestionSelectOpen(false)}
        onOk={handleRecognize}
        okText={`确认识别（${selectedQuestionIds.length} 题）`}
        okButtonProps={{ disabled: selectedQuestionIds.length === 0 }}
        width={640}
        confirmLoading={recognizing}
      >
        {loadingQuestions ? (
          <div className="flex justify-center py-8"><Spin /></div>
        ) : (
          <div className="space-y-3">
            <div className="flex gap-2 mb-2">
              <Button
                size="small"
                onClick={() => setSelectedQuestionIds(paperQuestions.map(pq => pq.questionId))}
              >
                全选
              </Button>
              <Button
                size="small"
                onClick={() => setSelectedQuestionIds([])}
              >
                全不选
              </Button>
              <span className="text-sm text-gray-500 leading-7 ml-2">
                已选 {selectedQuestionIds.length} / {paperQuestions.length} 题
              </span>
            </div>
            <Checkbox.Group
              value={selectedQuestionIds}
              onChange={(vals) => setSelectedQuestionIds(vals as string[])}
              className="w-full"
            >
              <div className="space-y-2 max-h-80 overflow-y-auto">
                {paperQuestions.map((pq, i) => (
                  <div key={pq.questionId} className="flex items-center gap-2 p-2 rounded hover:bg-gray-50">
                    <Checkbox value={pq.questionId} />
                    <Tag color={pq.isObjective ? 'blue' : 'green'} className="shrink-0">
                      {pq.question.questionType === 'FILL_IN_BLANK' ? '填空' : pq.isObjective ? '选择' : '解答'}
                    </Tag>
                    <span className="text-sm font-medium shrink-0">
                      第{i + 1}题
                    </span>
                    <span className="text-xs text-gray-400 shrink-0">
                      （{pq.score}分）
                    </span>
                    <span className="text-xs text-gray-500 truncate flex-1">
                      {pq.question.content.replace(/<[^>]+>/g, '').slice(0, 60)}
                      {pq.question.content.replace(/<[^>]+>/g, '').length > 60 ? '…' : ''}
                    </span>
                  </div>
                ))}
              </div>
            </Checkbox.Group>
          </div>
        )}
      </Modal>
    </div>
  )
}
