'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { format } from 'date-fns'
import { Button, Modal, Input, InputNumber, message, Popconfirm, Spin } from 'antd'
import { EditOutlined, CopyOutlined, FilePdfOutlined } from '@ant-design/icons'
import MathContent from '@/components/MathContent'
import ComprehensionRenderer from '@/components/ComprehensionRenderer'
import { apiGet, apiPut, apiPost } from '@/lib/api/client'

const TYPE_LABEL: Record<string, string> = {
  SINGLE_CHOICE: '单选', SHORT_ANSWER: '解答',
  MULTIPLE_CHOICE: '多选', FILL_IN_BLANK: '填空',
  CALCULATION: '计算', ESSAY: '论述', COMPREHENSION: '阅读',
}

interface PaperQuestion {
  id: number
  questionId: string
  sortOrder: number
  score: number
  isObjective: boolean
  question: {
    id: string
    content: string
    questionType: string
    difficulty: number
    answer?: object
  }
}

interface PaperData {
  id: string
  title: string
  subject: string
  totalScore: number
  creatorId: string
  createdAt: string
  creator: { name: string }
  paperQuestions: PaperQuestion[]
}

export default function PaperDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const router = useRouter()
  const [paperId, setPaperId] = useState<string>('')
  const [paper, setPaper] = useState<PaperData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [editModalOpen, setEditModalOpen] = useState(false)
  const [editTitle, setEditTitle] = useState('')
  const [saving, setSaving] = useState(false)
  const [copying, setCopying] = useState(false)
  const [editingScoreId, setEditingScoreId] = useState<string | null>(null)
  const [editScoreValue, setEditScoreValue] = useState<number>(0)

  useEffect(() => {
    params.then((p) => setPaperId(p.id))
  }, [params])

  const loadPaper = async () => {
    if (!paperId) return
    setLoading(true)
    setError(null)
    try {
      const json = await apiGet<PaperData>(`/api/papers/${paperId}/detail`)
      setPaper(json.data)
    } catch (e) {
      setError(e instanceof Error ? e.message : '加载失败')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (paperId) loadPaper()
  }, [paperId])

  const handleEditTitle = async () => {
    if (!editTitle.trim()) {
      message.error('标题不能为空')
      return
    }
    setSaving(true)
    try {
      await apiPut(`/api/papers/${paperId}`, { title: editTitle })
      message.success('试卷标题已更新')
      setEditModalOpen(false)
      loadPaper()
    } catch {
    } finally {
      setSaving(false)
    }
  }

  const handleSaveScore = async (questionId: string) => {
    setSaving(true)
    try {
      await apiPut(`/api/papers/${paperId}`, {
        questionScores: [{ questionId, score: editScoreValue }],
      })
      message.success('分值已更新')
      setEditingScoreId(null)
      loadPaper()
    } catch {
    } finally {
      setSaving(false)
    }
  }

  const handleDuplicate = async () => {
    setCopying(true)
    try {
      const json = await apiPost<PaperData>(`/api/papers/${paperId}`, { action: 'duplicate' })
      message.success('试卷已复制')
      router.push(`/dashboard/papers/${json.data.id}`)
    } catch {
    } finally {
      setCopying(false)
    }
  }

  const handleExportPdf = (type: 'answer-sheet' | 'paper') => {
    window.open(`/api/papers/${paperId}/export-pdf?type=${type}`, '_blank')
  }

  if (loading) {
    return (
      <div className="p-6 flex justify-center items-center min-h-[300px]">
        <Spin size="large" />
      </div>
    )
  }

  if (error || !paper) {
    return (
      <div className="p-6">
        <div className="text-red-500 text-sm bg-red-50 p-3 rounded">{error ?? '试卷不存在'}</div>
        <Link href="/dashboard/papers" className="text-sm text-blue-600 hover:underline mt-4 inline-block">
          ← 返回试卷列表
        </Link>
      </div>
    )
  }

  return (
    <div className="p-6 max-w-3xl">
      <div className="mb-4">
        <Link href="/dashboard/papers" className="text-sm text-gray-400 hover:text-blue-600">
          ← 返回试卷列表
        </Link>
      </div>

      <div className="bg-white border rounded-xl p-5 mb-6">
        <div className="flex items-start justify-between mb-3">
          <h1 className="text-xl font-bold text-gray-800">{paper.title}</h1>
          <div className="flex items-center gap-2">
            <Button
              size="small"
              icon={<EditOutlined />}
              onClick={() => { setEditTitle(paper.title); setEditModalOpen(true) }}
            >
              编辑
            </Button>
            <Popconfirm
              title="确认复制此试卷？"
              description="将创建一份副本"
              okText="确认"
              cancelText="取消"
              onConfirm={handleDuplicate}
            >
              <Button size="small" icon={<CopyOutlined />} loading={copying}>
                复制
              </Button>
            </Popconfirm>
            <Button
              size="small"
              icon={<FilePdfOutlined />}
              onClick={() => handleExportPdf('answer-sheet')}
            >
              导出答题卡
            </Button>
            <Button
              size="small"
              icon={<FilePdfOutlined />}
              onClick={() => handleExportPdf('paper')}
            >
              导出试卷
            </Button>
            <Link
              href={`/dashboard/papers/${paper.id}/answer-sheet`}
              className="text-sm bg-blue-600 hover:bg-blue-700 text-white px-3 py-1.5 rounded-lg transition-colors"
            >
              预览答题卡
            </Link>
          </div>
        </div>
        <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm text-gray-500">
          <span>总分：<strong className="text-gray-800">{paper.totalScore} 分</strong></span>
          <span>题数：<strong className="text-gray-800">{paper.paperQuestions.length} 题</strong></span>
          <span>出卷人：{paper.creator.name}</span>
          <span>创建时间：{format(new Date(paper.createdAt), 'yyyy-MM-dd HH:mm')}</span>
        </div>
      </div>

      <div className="space-y-3">
        {paper.paperQuestions.map((pq, idx) => (
          <div key={pq.id} className="bg-white border rounded-xl p-4">
            <div className="flex items-start gap-3">
              <span className="text-gray-400 text-sm shrink-0 mt-0.5">#{idx + 1}</span>
              <div className="flex-1">
                {pq.question.questionType === 'COMPREHENSION' ? (
                  <ComprehensionRenderer
                    content={pq.question.content}
                    parts={(pq.question.answer as { parts: Array<{ order: number; subContent?: string; answer: string; subType?: string; score?: number }> })?.parts ?? []}
                    showAnswers
                  />
                ) : (
                  <MathContent content={pq.question.content} />
                )}
                <div className="flex items-center gap-2 mt-2">
                  <span className="text-xs px-1.5 py-0.5 bg-gray-100 rounded text-gray-600">
                    {TYPE_LABEL[pq.question.questionType] ?? pq.question.questionType}
                  </span>
                  {editingScoreId === pq.questionId ? (
                    <span className="flex items-center gap-1">
                      <InputNumber
                        size="small"
                        min={0}
                        max={100}
                        value={editScoreValue}
                        onChange={(v) => setEditScoreValue(v ?? 0)}
                        style={{ width: 64 }}
                      />
                      <span className="text-xs text-gray-400">分</span>
                      <Button size="small" type="primary" loading={saving} onClick={() => handleSaveScore(pq.questionId)}>保存</Button>
                      <Button size="small" onClick={() => setEditingScoreId(null)}>取消</Button>
                    </span>
                  ) : (
                    <span
                      className="text-xs text-gray-400 cursor-pointer hover:text-blue-600"
                      onClick={() => { setEditingScoreId(pq.questionId); setEditScoreValue(pq.score) }}
                    >
                      {pq.score} 分 <EditOutlined style={{ fontSize: 10 }} />
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      <Modal
        title="编辑试卷标题"
        open={editModalOpen}
        onOk={handleEditTitle}
        onCancel={() => setEditModalOpen(false)}
        okText="保存"
        cancelText="取消"
        confirmLoading={saving}
      >
        <Input
          value={editTitle}
          onChange={(e) => setEditTitle(e.target.value)}
          placeholder="请输入试卷标题"
        />
      </Modal>
    </div>
  )
}
