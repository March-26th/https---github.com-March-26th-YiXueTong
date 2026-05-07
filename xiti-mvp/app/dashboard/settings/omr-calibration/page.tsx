'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import { Card, Form, Select, Slider, Button, message, Spin, Divider, Upload, Image } from 'antd'
import { ExperimentOutlined, SaveOutlined, UndoOutlined, UploadOutlined, EyeOutlined } from '@ant-design/icons'
import type { UploadFile } from 'antd'
import { apiGet, apiPut, apiPost } from '@/lib/api/client'

interface OmrConfig {
  binarizeMethod: 'fixed' | 'otsu' | 'adaptive'
  fixedThreshold: number
  minFilledRatio: number
  minGapRatio: number
  cornerMarginRatio: number
}

interface BubbleResult {
  option: string
  row: number
  col: number
  cx: number
  cy: number
  r: number
  fillRatio: number
}

interface QuestionResult {
  questionIndex: number
  options: Array<{ option: string; fillRatio: number; filled: boolean }>
  detected: string | null
  needsReview: boolean
}

interface CornerPoint {
  x: number
  y: number
}

interface PreviewResult {
  imageSize: { width: number; height: number }
  bubbles: BubbleResult[]
  results: QuestionResult[]
  config: OmrConfig
  detectedCorners: [CornerPoint, CornerPoint, CornerPoint, CornerPoint] | null
  expectedCorners: [CornerPoint, CornerPoint, CornerPoint, CornerPoint] | null
}

const DEFAULT_CONFIG: OmrConfig = {
  binarizeMethod: 'fixed',
  fixedThreshold: 128,
  minFilledRatio: 0.15,
  minGapRatio: 0.08,
  cornerMarginRatio: 0.3,
}

export default function OmrCalibrationPage() {
  const [config, setConfig] = useState<OmrConfig>(DEFAULT_CONFIG)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [form] = Form.useForm()
  const [previewLoading, setPreviewLoading] = useState(false)
  const [previewResult, setPreviewResult] = useState<PreviewResult | null>(null)
  const [imageUrl, setImageUrl] = useState<string | null>(null)
  const [imageFile, setImageFile] = useState<File | null>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    setLoading(true)
    apiGet<OmrConfig>('/api/omr-config')
      .then((json) => {
        setConfig(json.data)
        form.setFieldsValue(json.data)
      })
      .catch(() => message.error('加载配置失败'))
      .finally(() => setLoading(false))
  }, [form])

  const handleSave = async () => {
    setSaving(true)
    try {
      const values = form.getFieldsValue()
      const json = await apiPut<OmrConfig>('/api/omr-config', values)
      message.success('配置已保存')
      setConfig(json.data)
    } catch {
      // apiPut already shows message.error
    } finally {
      setSaving(false)
    }
  }

  const handleReset = () => {
    form.setFieldsValue(DEFAULT_CONFIG)
    setConfig(DEFAULT_CONFIG)
    message.info('已重置为默认值（需点击保存生效）')
  }

  const handlePreview = useCallback(async () => {
    if (!imageFile) {
      message.warning('请先上传样例答题卡图片')
      return
    }

    setPreviewLoading(true)
    try {
      const values = form.getFieldsValue()
      const formData = new FormData()
      formData.append('image', imageFile)
      formData.append('config', JSON.stringify(values))

      const json = await apiPost<PreviewResult>('/api/omr-config/preview', formData)
      setPreviewResult(json.data)
      setConfig(values)
    } catch {
      // apiPost already shows message.error
    } finally {
      setPreviewLoading(false)
    }
  }, [imageFile, form])

  useEffect(() => {
    if (!previewResult || !imageUrl || !canvasRef.current) return

    const canvas = canvasRef.current
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const img = new window.Image()
    img.onload = () => {
      const scale = Math.min(600 / img.width, 400 / img.height)
      canvas.width = img.width * scale
      canvas.height = img.height * scale
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height)

      const scaleX = canvas.width / previewResult.imageSize.width
      const scaleY = canvas.height / previewResult.imageSize.height

      if (previewResult.expectedCorners) {
        const ec = previewResult.expectedCorners
        ctx.setLineDash([6, 4])
        ctx.strokeStyle = 'rgba(0, 120, 255, 0.7)'
        ctx.lineWidth = 2
        ctx.beginPath()
        ctx.moveTo(ec[0].x * scaleX, ec[0].y * scaleY)
        ctx.lineTo(ec[1].x * scaleX, ec[1].y * scaleY)
        ctx.lineTo(ec[3].x * scaleX, ec[3].y * scaleY)
        ctx.lineTo(ec[2].x * scaleX, ec[2].y * scaleY)
        ctx.closePath()
        ctx.stroke()

        for (const pt of ec) {
          ctx.beginPath()
          ctx.arc(pt.x * scaleX, pt.y * scaleY, 6, 0, Math.PI * 2)
          ctx.fillStyle = 'rgba(0, 120, 255, 0.4)'
          ctx.fill()
          ctx.strokeStyle = 'rgba(0, 120, 255, 0.9)'
          ctx.lineWidth = 2
          ctx.setLineDash([])
          ctx.stroke()
        }
        ctx.setLineDash([])
      }

      if (previewResult.detectedCorners) {
        const dc = previewResult.detectedCorners
        ctx.setLineDash([4, 4])
        ctx.strokeStyle = 'rgba(255, 160, 0, 0.8)'
        ctx.lineWidth = 2
        ctx.beginPath()
        ctx.moveTo(dc[0].x * scaleX, dc[0].y * scaleY)
        ctx.lineTo(dc[1].x * scaleX, dc[1].y * scaleY)
        ctx.lineTo(dc[3].x * scaleX, dc[3].y * scaleY)
        ctx.lineTo(dc[2].x * scaleX, dc[2].y * scaleY)
        ctx.closePath()
        ctx.stroke()

        for (const pt of dc) {
          ctx.beginPath()
          ctx.arc(pt.x * scaleX, pt.y * scaleY, 6, 0, Math.PI * 2)
          ctx.fillStyle = 'rgba(255, 160, 0, 0.5)'
          ctx.fill()
          ctx.strokeStyle = 'rgba(255, 160, 0, 0.9)'
          ctx.lineWidth = 2
          ctx.setLineDash([])
          ctx.stroke()
        }
        ctx.setLineDash([])
      }

      for (const bubble of previewResult.bubbles) {
        const x = bubble.cx * scaleX
        const y = bubble.cy * scaleY
        const r = bubble.r * Math.min(scaleX, scaleY)

        ctx.beginPath()
        ctx.arc(x, y, r, 0, Math.PI * 2)

        if (bubble.fillRatio >= config.minFilledRatio) {
          ctx.fillStyle = 'rgba(0, 200, 0, 0.3)'
          ctx.strokeStyle = 'rgba(0, 200, 0, 0.8)'
        } else {
          ctx.fillStyle = 'rgba(200, 0, 0, 0.1)'
          ctx.strokeStyle = 'rgba(200, 0, 0, 0.5)'
        }
        ctx.fill()
        ctx.lineWidth = 2
        ctx.stroke()

        ctx.fillStyle = '#fff'
        ctx.font = 'bold 10px sans-serif'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(`${bubble.option}:${Math.round(bubble.fillRatio * 100)}%`, x, y)
      }
    }
    img.src = imageUrl
  }, [previewResult, imageUrl, config.minFilledRatio])

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Spin size="large" />
      </div>
    )
  }

  return (
    <div className="p-6 max-w-4xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-gray-800 flex items-center gap-2">
            <ExperimentOutlined /> OMR 校准参数
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            调整答题卡涂卡识别参数，上传样例图片可实时预览效果
          </p>
        </div>
        <div className="flex gap-2">
          <Button icon={<UndoOutlined />} onClick={handleReset}>重置默认</Button>
          <Button type="primary" icon={<SaveOutlined />} loading={saving} onClick={handleSave}>
            保存配置
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card title="参数设置">
          <Form form={form} layout="vertical" initialValues={config}>
            <Form.Item
              name="binarizeMethod"
              label="二值化方法"
              tooltip="将灰度图转为黑白图的方法"
            >
              <Select>
                <Select.Option value="fixed">固定阈值 (Fixed)</Select.Option>
                <Select.Option value="otsu">大津法 (Otsu)</Select.Option>
                <Select.Option value="adaptive">自适应阈值 (Adaptive)</Select.Option>
              </Select>
            </Form.Item>

            <Form.Item
              noStyle
              shouldUpdate={(prev, cur) => prev.binarizeMethod !== cur.binarizeMethod}
            >
              {({ getFieldValue }) =>
                getFieldValue('binarizeMethod') === 'fixed' ? (
                  <Form.Item
                    name="fixedThreshold"
                    label="固定阈值"
                    tooltip="灰度值低于此阈值的像素视为黑色"
                  >
                    <Slider min={50} max={220} step={1} marks={{ 50: '50', 128: '128', 200: '200' }} />
                  </Form.Item>
                ) : null
              }
            </Form.Item>

            <Divider />

            <Form.Item
              name="minFilledRatio"
              label="最小填充率"
              tooltip="气泡内黑色像素占比低于此值视为未涂"
            >
              <Slider
                min={0.01} max={0.5} step={0.01}
                marks={{ 0.05: '5%', 0.15: '15%', 0.3: '30%', 0.5: '50%' }}
                tooltip={{ formatter: (v) => `${((v ?? 0) * 100).toFixed(0)}%` }}
              />
            </Form.Item>

            <Form.Item
              name="minGapRatio"
              label="最小间距"
              tooltip="最高填充率与次高填充率之差低于此值时标记为需人工复核"
            >
              <Slider
                min={0.01} max={0.3} step={0.01}
                marks={{ 0.03: '3%', 0.08: '8%', 0.15: '15%', 0.3: '30%' }}
                tooltip={{ formatter: (v) => `${((v ?? 0) * 100).toFixed(0)}%` }}
              />
            </Form.Item>

            <Divider />

            <Form.Item
              name="cornerMarginRatio"
              label="角标搜索范围"
              tooltip="角标检测时从图片四角向内搜索的范围比例，值越大搜索范围越宽"
            >
              <Slider
                min={0.1} max={0.5} step={0.05}
                marks={{ 0.1: '10%', 0.3: '30%', 0.5: '50%' }}
                tooltip={{ formatter: (v) => `${((v ?? 0) * 100).toFixed(0)}%` }}
              />
            </Form.Item>
          </Form>
        </Card>

        <Card title="样例图片预览" extra={
          <Button
            type="primary"
            icon={<EyeOutlined />}
            loading={previewLoading}
            disabled={!imageFile}
            onClick={handlePreview}
          >
            应用参数预览
          </Button>
        }>
          <Upload
            accept="image/*"
            maxCount={1}
            showUploadList={false}
            beforeUpload={(file) => {
              setImageFile(file)
              setImageUrl(URL.createObjectURL(file))
              setPreviewResult(null)
              return false
            }}
          >
            <Button icon={<UploadOutlined />}>上传样例答题卡</Button>
          </Upload>

          {imageUrl && (
            <div className="mt-4">
              {!previewResult ? (
                <Image
                  src={imageUrl}
                  alt="样例答题卡"
                  className="max-w-full rounded border"
                  style={{ maxHeight: 400 }}
                />
              ) : (
                <canvas
                  ref={canvasRef}
                  className="max-w-full rounded border"
                />
              )}
            </div>
          )}

          {!imageUrl && (
            <div className="mt-4 text-center text-gray-400 py-12 border-2 border-dashed rounded-lg">
              上传一张答题卡图片，调整参数后点击"应用参数预览"查看效果
            </div>
          )}

          {previewResult && (
            <div className="mt-4 space-y-2">
              <h4 className="text-sm font-semibold text-gray-700">角标检测</h4>
              <div className="flex items-center gap-2 text-sm">
                {previewResult.detectedCorners ? (
                  <>
                    <span className="text-green-600 font-semibold">检测成功</span>
                    <span className="text-xs text-gray-400">
                      四角: {previewResult.detectedCorners.map((p) => `(${p.x},${p.y})`).join(' ')}
                    </span>
                  </>
                ) : (
                  <span className="text-red-500 font-semibold">未检测到角标</span>
                )}
              </div>
              <div className="flex gap-3 text-xs text-gray-400">
                <span><span className="inline-block w-3 h-0.5 bg-blue-400 align-middle mr-1" style={{ borderTop: '2px dashed rgba(0,120,255,0.7)' }}></span>期望位置</span>
                <span><span className="inline-block w-3 h-0.5 bg-orange-400 align-middle mr-1" style={{ borderTop: '2px dashed rgba(255,160,0,0.8)' }}></span>检测位置</span>
              </div>

              <Divider style={{ margin: '8px 0' }} />

              <h4 className="text-sm font-semibold text-gray-700">识别结果</h4>
              <div className="space-y-1">
                {previewResult.results.map((r) => (
                  <div key={r.questionIndex} className="flex items-center gap-2 text-sm">
                    <span className="text-gray-500 w-16">第{r.questionIndex}题:</span>
                    <span className={`font-mono font-semibold ${r.detected ? 'text-green-600' : 'text-gray-400'}`}>
                      {r.detected ?? '未检测到'}
                    </span>
                    {r.needsReview && (
                      <span className="text-xs bg-yellow-100 text-yellow-700 px-1.5 py-0.5 rounded">需复核</span>
                    )}
                    <span className="text-xs text-gray-400 ml-auto">
                      {r.options.map((o) => `${o}:${Math.round(o.fillRatio * 100)}%`).join(' ')}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </Card>
      </div>

      <Card title="参数说明" size="small">
        <div className="text-sm text-gray-600 space-y-2">
          <p><strong>二值化方法：</strong>将灰度图转为黑白图的方法，直接影响涂卡检测的准确性。</p>
          <ul className="list-disc pl-5 space-y-1">
            <li><strong>固定阈值</strong>：使用固定灰度值作为阈值，适合扫描质量稳定的场景</li>
            <li><strong>大津法</strong>：自动计算最佳阈值，适合扫描质量波动的场景</li>
            <li><strong>自适应阈值</strong>：根据局部区域动态计算阈值，适合光照不均的场景</li>
          </ul>
          <p><strong>最小填充率：</strong>气泡内黑色像素占比低于此值视为未涂卡。默认 15%。</p>
          <p><strong>最小间距：</strong>最高填充率与次高填充率之差低于此值时标记为需人工复核。默认 8%。</p>
          <p><strong>角标搜索范围：</strong>角标检测时从图片四角向内搜索的范围比例。值越大允许角标偏离理论位置越远，但可能误检。默认 30%。</p>
          <p className="text-xs text-gray-400 mt-2">预览图中：<span className="text-blue-500">蓝色虚线</span>为期望角标位置，<span className="text-orange-500">橙色虚线</span>为实际检测位置。</p>
        </div>
      </Card>
    </div>
  )
}
