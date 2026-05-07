'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { format } from 'date-fns'
import { Button, InputNumber, Input, Popconfirm, Tag, message, Spin } from 'antd'
import { CheckCircleOutlined, ReloadOutlined, EditOutlined } from '@ant-design/icons'
import MathContent from '@/components/MathContent'
import ComprehensionRenderer from '@/components/ComprehensionRenderer'
import { apiGet, apiPut, apiPost } from '@/lib/api/client'

function getActiveRole(): string | null {
  if (typeof document === 'undefined') return null
  const match = document.cookie.match(/(?:^|;\s*)active-role=([^;]*)/)
  return match ? decodeURIComponent(match[1]) : null
}

const TYPE_LABEL: Record<string, string> = {
  SINGLE_CHOICE: '单选', SHORT_ANSWER: '解答',
  MULTIPLE_CHOICE: '多选', FILL_IN_BLANK: '填空',
  CALCULATION: '计算', ESSAY: '论述', COMPREHENSION: '阅读',
}

const STATUS_LABEL: Record<string, string> = {
  COMPLETED: '已完成', GRADING: '批改中', PENDING: '待批改',
}

const SCORE_STATUS_LABEL: Record<string, string> = {
  FINAL: '已定稿', PENDING_REVIEW: '待复核',
}

interface DetailItem {
  id: number
  questionId: string
  studentAnswer: string
  isCorrect: boolean | null
  score: number
  fullScore: number
  scoreStatus: string
  aiComment: string | null
  needsReview: boolean
  questionContent: string
  questionType: string
  questionAnswer?: { parts: Array<{ order: number; subContent?: string; answer: string; subType?: string; score?: number; acceptAnswers?: string[]; rubric?: string[] }> }
  sortOrder: number
}

interface RecordData {
  id: string
  studentName: string
  studentNumber: string | null
  totalScore: number
  fullScore: number
  status: string
  scoreStatus: string
  gradedAt: string | null
  paper: { title: string; totalScore: number }
  details: DetailItem[]
}

export default function RecordDetail({ recordId, backHref }: { recordId: string; backHref: string }) {
  const [record, setRecord] = useState<RecordData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [editingDetail, setEditingDetail] = useState<number | null>(null)
  const [editScore, setEditScore] = useState<number>(0)
  const [editComment, setEditComment] = useState<string>('')
  const [saving, setSaving] = useState(false)
  const [regradingId, setRegradingId] = useState<number | null>(null)
  const [isStudent, setIsStudent] = useState(false)

  useEffect(() => {
    setIsStudent(getActiveRole() === 'STUDENT')
  }, [])

  const loadRecord = async () => {
    if (!recordId) return
    setLoading(true)
    setError(null)
    try {
      const json = await apiGet<RecordData>(`/api/records/${recordId}`)
      setRecord(json.data)
    } catch (e) {
      setError(e instanceof Error ? e.message : '加载失败')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (recordId) loadRecord()
  }, [recordId])

  const handleSaveScore = async (detailId: number) => {
    setSaving(true)
    try {
      await apiPut(`/api/records/${recordId}`, {
        detailId,
        score: editScore,
      })
      message.success('分数已更新')
      setEditingDetail(null)
      loadRecord()
    } catch {
    } finally {
      setSaving(false)
    }
  }

  const handleSaveComment = async (detailId: number) => {
    setSaving(true)
    try {
      await apiPut(`/api/records/${recordId}`, {
        detailId,
        aiComment: editComment,
      })
      message.success('评语已更新')
      setEditingDetail(null)
      loadRecord()
    } catch {
    } finally {
      setSaving(false)
    }
  }

  const handleFinalize = async () => {
    setSaving(true)
    try {
      await apiPost(`/api/records/${recordId}`, { action: 'finalize' })
      message.success('已确认定稿')
      loadRecord()
    } catch {
    } finally {
      setSaving(false)
    }
  }

  const handleRegrade = async (detailId: number) => {
    setRegradingId(detailId)
    try {
      await apiPost(`/api/records/${recordId}`, { action: 'regrade', detailId })
      message.success('重新批改完成')
      loadRecord()
    } catch {
    } finally {
      setRegradingId(null)
    }
  }

  const startEditScore = (d: DetailItem) => {
    setEditingDetail(d.id)
    setEditScore(d.score)
    setEditComment(d.aiComment ?? '')
  }

  if (loading) {
    return (
      <div className="p-6 flex justify-center items-center min-h-[300px]">
        <Spin size="large" />
      </div>
    )
  }

  if (error || !record) {
    return (
      <div className="p-6">
        <div className="text-red-500 text-sm bg-red-50 p-3 rounded">{error ?? '记录不存在'}</div>
        <Link href={backHref} className="text-sm text-blue-600 hover:underline mt-4 inline-block">
          ← 返回成绩列表
        </Link>
      </div>
    )
  }

  return (
    <div className="p-6 max-w-3xl">
      <div className="mb-4">
        <Link href={backHref} className="text-sm text-gray-400 hover:text-blue-600">
          ← 返回成绩列表
        </Link>
      </div>

      <div className="bg-white border rounded-xl p-5 mb-6">
        <div className="flex items-start justify-between mb-3">
          <h1 className="text-xl font-bold text-gray-800">
            {record.studentName}{record.studentNumber ? `（${record.studentNumber}）` : ''} · {record.paper.title}
          </h1>
          {record.scoreStatus === 'PENDING_REVIEW' && !isStudent && (
            <Popconfirm
              title="确认定稿？"
              description="定稿后所有待复核项将标记为已定稿"
              okText="确认定稿"
              cancelText="取消"
              onConfirm={handleFinalize}
            >
              <Button
                type="primary"
                icon={<CheckCircleOutlined />}
                loading={saving}
                size="small"
              >
                确认定稿
              </Button>
            </Popconfirm>
          )}
        </div>
        <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm text-gray-500">
          <span>得分：<strong className="text-blue-600 text-base">{record.totalScore}</strong> / {record.fullScore} 分</span>
          <span>题数：<strong className="text-gray-800">{record.details.length} 题</strong></span>
          <span>批改状态：{STATUS_LABEL[record.status] ?? record.status}</span>
          <span>成绩状态：<strong className={record.scoreStatus === 'PENDING_REVIEW' ? 'text-orange-500' : 'text-green-600'}>{SCORE_STATUS_LABEL[record.scoreStatus] ?? record.scoreStatus}</strong></span>
          {record.gradedAt && <span>批改时间：{format(new Date(record.gradedAt), 'yyyy-MM-dd HH:mm')}</span>}
        </div>
      </div>

      <div className="space-y-3">
        {record.details.map((d, idx) => {
          const isEditing = editingDetail === d.id

          return (
            <div key={d.id} className="bg-white border rounded-xl p-4">
              <div className="flex items-start gap-3">
                <span className="text-gray-400 text-sm shrink-0 mt-0.5">#{idx + 1}</span>
                <div className="flex-1 min-w-0">
                  <div className="text-sm text-gray-800 mb-2">
                    {d.questionType === 'COMPREHENSION' && d.questionAnswer?.parts?.length ? (
                      <ComprehensionRenderer
                        content={d.questionContent}
                        parts={d.questionAnswer.parts}
                        showAnswers
                      />
                    ) : (
                      <MathContent content={d.questionContent} />
                    )}
                  </div>

                  <div className="flex items-center gap-2 mb-2">
                    <span className="text-xs px-1.5 py-0.5 bg-gray-100 rounded text-gray-600">
                      {TYPE_LABEL[d.questionType] ?? d.questionType}
                    </span>
                    <span className={`text-xs px-1.5 py-0.5 rounded ${d.isCorrect ? 'bg-green-50 text-green-700' : d.isCorrect === false ? 'bg-red-50 text-red-600' : 'bg-gray-50 text-gray-500'}`}>
                      {d.isCorrect === true ? '正确' : d.isCorrect === false ? '错误' : '未判定'}
                    </span>
                  </div>

                  {d.studentAnswer && (
                    <div className="mb-2">
                      <span className="text-xs text-gray-400">学生作答：</span>
                      {d.questionType === 'FILL_IN_BLANK' ? (
                        <div className="flex flex-wrap gap-2 mt-1">
                          {d.studentAnswer.split('；').map((ans, i) => (
                            <span key={i} className="text-sm bg-gray-100 px-2 py-0.5 rounded">
                              第{i + 1}空：{ans}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="text-sm text-gray-700">{d.studentAnswer}</span>
                      )}
                    </div>
                  )}

                  {isEditing ? (
                    <div className="space-y-2 mt-2 p-3 bg-gray-50 rounded-lg">
                      <div className="flex items-center gap-2">
                        <span className="text-sm text-gray-600">分数：</span>
                        <InputNumber
                          min={0}
                          max={d.fullScore}
                          value={editScore}
                          onChange={(v) => setEditScore(v ?? 0)}
                          size="small"
                          style={{ width: 80 }}
                        />
                        <span className="text-sm text-gray-400">/ {d.fullScore}</span>
                        <Button
                          size="small"
                          type="primary"
                          loading={saving}
                          onClick={() => handleSaveScore(d.id)}
                        >
                          保存
                        </Button>
                        <Button size="small" onClick={() => setEditingDetail(null)}>取消</Button>
                      </div>
                      <div>
                        <span className="text-sm text-gray-600">AI 评语：</span>
                        <Input.TextArea
                          value={editComment}
                          onChange={(e) => setEditComment(e.target.value)}
                          rows={2}
                          className="mt-1"
                        />
                        <Button
                          size="small"
                          type="primary"
                          loading={saving}
                          onClick={() => handleSaveComment(d.id)}
                          className="mt-1"
                        >
                          保存评语
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <>
                      {d.aiComment && (
                        <div className="bg-blue-50 rounded-lg p-2.5 text-sm text-blue-800 mb-2">
                          <span className="text-xs text-blue-500 mr-1">AI 评语：</span>
                          {d.aiComment}
                        </div>
                      )}

                      <div className="flex items-center gap-2 mt-2">
                        <span className={`text-sm font-semibold ${d.score >= d.fullScore ? 'text-green-600' : d.score > 0 ? 'text-orange-500' : 'text-red-500'}`}>
                          {d.score} / {d.fullScore} 分
                        </span>
                        {d.scoreStatus === 'PENDING_REVIEW' && (
                          <Tag color="warning" className="text-xs">待复核</Tag>
                        )}
                      </div>

                      {!isStudent && (
                      <div className="flex items-center gap-2 mt-2">
                        <Button
                          size="small"
                          icon={<EditOutlined />}
                          onClick={() => startEditScore(d)}
                        >
                          改分
                        </Button>
                        <Popconfirm
                          title="确认重新批改？"
                          description="将重新调用 AI 批改此题"
                          okText="确认"
                          cancelText="取消"
                          onConfirm={() => handleRegrade(d.id)}
                        >
                          <Button
                            size="small"
                            icon={<ReloadOutlined />}
                            loading={regradingId === d.id}
                          >
                            重新批改
                          </Button>
                        </Popconfirm>
                      </div>
                      )}
                    </>
                  )}
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
