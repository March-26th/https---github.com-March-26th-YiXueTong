'use client'

import { useEffect, useState } from 'react'
import dynamic from 'next/dynamic'
import { apiGet, apiPatch } from '@/lib/api/client'
import { message } from 'antd'
import MathContent from '@/components/MathContent'
import ComprehensionRenderer from '@/components/ComprehensionRenderer'

const ReactECharts = dynamic(() => import('echarts-for-react'), { ssr: false })

const SUBJECT_LABEL: Record<string, string> = {
  MATHEMATICS: '数学', PHYSICS: '物理', CHEMISTRY: '化学',
  BIOLOGY: '生物', HISTORY: '历史', GEOGRAPHY: '地理',
  POLITICS: '政治', CHINESE: '语文', ENGLISH: '英语',
}

type ErrorLevel = 'all' | 'wrong' | 'partial_low' | 'partial_high'

const ERROR_LEVEL_OPTIONS: Array<{ value: ErrorLevel; label: string; color: string }> = [
  { value: 'all', label: '全部程度', color: '' },
  { value: 'wrong', label: '🔴 失分多', color: '#ef4444' },
  { value: 'partial_low', label: '🟠 待加强', color: '#f97316' },
  { value: 'partial_high', label: '🟡 可精进', color: '#eab308' },
]

function getErrorLevel(score: number, fullScore: number): ErrorLevel {
  if (fullScore <= 0) return 'wrong'
  const rate = score / fullScore
  if (rate < 0.3) return 'wrong'
  if (rate < 0.7) return 'partial_low'
  return 'partial_high'
}

function getErrorLevelColor(level: ErrorLevel): string {
  if (level === 'wrong') return '#ef4444'
  if (level === 'partial_low') return '#f97316'
  return '#eab308'
}

function getErrorLevelLabel(level: ErrorLevel): string {
  if (level === 'wrong') return '失分多'
  if (level === 'partial_low') return '待加强'
  return '可精进'
}

interface WrongItem {
  id: number
  studentAnswer: string
  score: number
  fullScore: number
  isCorrect: boolean | null
  aiComment: string | null
  mastered: boolean
  answerRecord: { paper: { title: string; subject: string } }
  question: {
    id: string
    content: string
    answer: { parts: Array<{ answer: string }> }
    knowledgePoints: Array<{ knowledgePoint: { id: number; name: string } }>
  }
}

interface KpStat {
  id: number
  name: string
  subject: string
  count: number
  masteredCount: number
}

type TabKey = 'list' | 'stats' | 'practice'

export default function WrongBookPage() {
  const [items, setItems] = useState<WrongItem[]>([])
  const [kpStats, setKpStats] = useState<KpStat[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [subjectFilter, setSubjectFilter] = useState<string>('')
  const [kpFilter, setKpFilter] = useState<number | null>(null)
  const [masteredFilter, setMasteredFilter] = useState<boolean | undefined>(undefined)
  const [errorLevelFilter, setErrorLevelFilter] = useState<ErrorLevel>('all')
  const [tab, setTab] = useState<TabKey>('list')
  const [practiceIndex, setPracticeIndex] = useState(0)
  const [practiceAnswer, setPracticeAnswer] = useState('')
  const [showAnswer, setShowAnswer] = useState(false)

  useEffect(() => {
    let cancelled = false
    const doLoad = async () => {
      setLoading(true)
      setError(null)
      try {
        const params = new URLSearchParams()
        if (subjectFilter) params.set('subject', subjectFilter)
        if (kpFilter) params.set('knowledgePointId', String(kpFilter))
        if (masteredFilter !== undefined) params.set('mastered', String(masteredFilter))
        params.set('pageSize', '100')

        const [wrongJson, statsJson] = await Promise.all([
          apiGet<WrongItem[]>(`/api/wrong-book?${params.toString()}`),
          apiGet<KpStat[]>('/api/wrong-book/stats'),
        ])
        if (!cancelled) {
          setItems(wrongJson.data)
          setKpStats(statsJson.data)
        }
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : '加载失败')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    doLoad()
    return () => { cancelled = true }
  }, [subjectFilter, kpFilter, masteredFilter])

  const handleToggleMastered = async (detailId: number) => {
    try {
      await apiPatch(`/api/wrong-book/${detailId}`, {})
      message.success('状态已更新')
      window.location.reload()
    } catch {
    }
  }

  const filteredItems = errorLevelFilter === 'all'
    ? items
    : items.filter((item) => getErrorLevel(item.score, item.fullScore) === errorLevelFilter)

  const practiceItems = filteredItems.filter((item) => !item.mastered)
  const currentPractice = practiceItems[practiceIndex]

  const handleNextPractice = () => {
    setPracticeAnswer('')
    setShowAnswer(false)
    if (practiceIndex < practiceItems.length - 1) {
      setPracticeIndex(practiceIndex + 1)
    }
  }

  const handlePrevPractice = () => {
    setPracticeAnswer('')
    setShowAnswer(false)
    if (practiceIndex > 0) {
      setPracticeIndex(practiceIndex - 1)
    }
  }

  const statsOption = kpStats.length > 0 ? {
    tooltip: {
      trigger: 'axis' as const,
      axisPointer: { type: 'shadow' as const },
    },
    grid: { top: 20, right: 20, bottom: 60, left: 80 },
    xAxis: {
      type: 'category' as const,
      data: kpStats.map((s) => s.name.length > 6 ? s.name.slice(0, 6) + '…' : s.name),
      axisLabel: { fontSize: 11, rotate: 30 },
    },
    yAxis: { type: 'value' as const },
    series: [
      {
        name: '错误次数',
        type: 'bar',
        data: kpStats.map((s) => s.count),
        itemStyle: { color: '#ef4444' },
      },
      {
        name: '已掌握',
        type: 'bar',
        data: kpStats.map((s) => s.masteredCount),
        itemStyle: { color: '#22c55e' },
      },
    ],
  } : null

  const uniqueSubjects = [...new Set(items.map((i) => i.answerRecord.paper.subject))]
  const uniqueKpEntries = items.flatMap((i) =>
    i.question.knowledgePoints.map((kp) => ({ id: kp.knowledgePoint.id, name: kp.knowledgePoint.name }))
  )
  const uniqueKps = [...new Map(uniqueKpEntries.map((kp) => [kp.id, kp])).values()]

  if (loading) return (
    <div className="flex items-center justify-center h-64">
      <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
    </div>
  )
  if (error) return (
    <div className="p-8 text-center">
      <p className="text-red-500 mb-4">{error}</p>
      <button onClick={() => window.location.reload()} className="text-blue-600 hover:underline text-sm">重试</button>
    </div>
  )

  return (
    <div className="p-8 space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold text-gray-800">错题本</h1>
        <div className="flex gap-2">
          {(['list', 'stats', 'practice'] as TabKey[]).map((t) => (
            <button
              key={t}
              onClick={() => { setTab(t); setPracticeIndex(0); setPracticeAnswer(''); setShowAnswer(false) }}
              className={`px-3 py-1.5 rounded-lg text-sm ${
                tab === t ? 'bg-blue-600 text-white' : 'bg-white border border-gray-300 text-gray-600 hover:bg-gray-50'
              }`}
            >
              {t === 'list' ? '错题列表' : t === 'stats' ? '错题统计' : '错题重练'}
            </button>
          ))}
        </div>
      </div>

      {tab === 'list' && (
        <>
          <div className="flex flex-wrap gap-3 items-center">
            <select
              value={subjectFilter}
              onChange={(e) => { setSubjectFilter(e.target.value); setKpFilter(null) }}
              className="border border-gray-300 rounded-lg px-3 py-1.5 text-sm bg-white"
            >
              <option value="">全部学科</option>
              {uniqueSubjects.map((s) => (
                <option key={s} value={s}>{SUBJECT_LABEL[s] ?? s}</option>
              ))}
            </select>
            <select
              value={errorLevelFilter}
              onChange={(e) => setErrorLevelFilter(e.target.value as ErrorLevel)}
              className="border border-gray-300 rounded-lg px-3 py-1.5 text-sm bg-white"
            >
              {ERROR_LEVEL_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
            <select
              value={kpFilter ?? ''}
              onChange={(e) => setKpFilter(e.target.value ? Number(e.target.value) : null)}
              className="border border-gray-300 rounded-lg px-3 py-1.5 text-sm bg-white"
            >
              <option value="">全部知识点</option>
              {uniqueKps.map((kp) => (
                <option key={kp.id} value={kp.id}>{kp.name}</option>
              ))}
            </select>
            <select
              value={masteredFilter === true ? 'true' : masteredFilter === false ? 'false' : ''}
              onChange={(e) => setMasteredFilter(e.target.value === 'true' ? true : e.target.value === 'false' ? false : undefined)}
              className="border border-gray-300 rounded-lg px-3 py-1.5 text-sm bg-white"
            >
              <option value="">全部状态</option>
              <option value="false">未掌握</option>
              <option value="true">已掌握</option>
            </select>
          </div>

          {filteredItems.length === 0 ? (
            <p className="text-gray-500 py-8 text-center">暂无错题记录，继续保持！</p>
          ) : (
            <div className="space-y-4">
              {filteredItems.map((item) => {
                const level = getErrorLevel(item.score, item.fullScore)
                const levelColor = getErrorLevelColor(level)
                const scoreRate = item.fullScore > 0 ? (item.score / item.fullScore * 100) : 0
                return (
                  <div key={item.id} className={`bg-white rounded-xl shadow p-5 space-y-3 ${item.mastered ? 'opacity-60' : ''}`}>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span
                          className="inline-block w-2.5 h-2.5 rounded-full flex-shrink-0"
                          style={{ backgroundColor: levelColor }}
                        />
                        <span className="text-xs text-gray-500">{item.answerRecord.paper.title}</span>
                        <span
                          className="text-xs px-1.5 py-0.5 rounded"
                          style={{ backgroundColor: levelColor + '18', color: levelColor }}
                        >
                          {getErrorLevelLabel(level)}
                        </span>
                      </div>
                      <div className="flex gap-1 items-center">
                        {item.question.knowledgePoints.map((kp, i) => (
                          <span key={i} className="text-xs bg-blue-50 text-blue-600 px-2 py-0.5 rounded">
                            {kp.knowledgePoint.name}
                          </span>
                        ))}
                        <button
                          onClick={() => handleToggleMastered(item.id)}
                          className={`text-xs px-2 py-0.5 rounded ml-2 ${
                            item.mastered
                              ? 'bg-green-50 text-green-600 hover:bg-green-100'
                              : 'bg-gray-50 text-gray-500 hover:bg-gray-100'
                          }`}
                        >
                          {item.mastered ? '✓ 已掌握' : '标记已掌握'}
                        </button>
                      </div>
                    </div>
                    <div className="text-sm text-gray-800">
                      {item.question.questionType === 'COMPREHENSION' ? (
                        <ComprehensionRenderer
                          content={item.question.content}
                          parts={(item.question.answer as { parts: Array<{ order: number; subContent?: string; answer: string; subType?: string; score?: number }> })?.parts ?? []}
                        />
                      ) : (
                        <MathContent content={item.question.content} />
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-4 text-sm">
                      <div>
                        <span className="text-gray-500">我的答案：</span>
                        <span className="text-red-600"><MathContent content={item.studentAnswer || '（未作答）'} inline /></span>
                      </div>
                      <div>
                        <span className="text-gray-500">正确答案：</span>
                        <span className="text-green-600">
                          <MathContent content={item.question.answer.parts.map((p) => p.answer).join('；')} inline />
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 text-xs text-gray-500">
                      <span>得分：{item.score}/{item.fullScore}</span>
                      <div className="flex-1 max-w-[200px]">
                        <div className="w-full bg-gray-200 rounded-full h-1.5">
                          <div
                            className="h-1.5 rounded-full transition-all"
                            style={{ width: `${scoreRate}%`, backgroundColor: levelColor }}
                          />
                        </div>
                      </div>
                      <span style={{ color: levelColor }}>{scoreRate.toFixed(0)}%</span>
                      {item.aiComment && <span className="ml-auto">AI 评语：{item.aiComment}</span>}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </>
      )}

      {tab === 'stats' && (
        <>
          {kpStats.length === 0 ? (
            <p className="text-gray-500 py-8 text-center">暂无错题统计数据</p>
          ) : (
            <div className="space-y-6">
              <div className="bg-white rounded-xl shadow p-5">
                <h2 className="text-sm font-semibold text-gray-600 mb-3">按知识点错题统计</h2>
                <ReactECharts option={statsOption!} style={{ height: 300 }} />
              </div>
              <div className="bg-white rounded-xl shadow overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-4 py-3 text-left text-gray-600">知识点</th>
                      <th className="px-4 py-3 text-center text-gray-600">学科</th>
                      <th className="px-4 py-3 text-center text-gray-600">错误次数</th>
                      <th className="px-4 py-3 text-center text-gray-600">已掌握</th>
                      <th className="px-4 py-3 text-center text-gray-600">掌握率</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {kpStats.map((s) => (
                      <tr key={s.id} className="hover:bg-gray-50">
                        <td className="px-4 py-3">{s.name}</td>
                        <td className="px-4 py-3 text-center">
                          <span className="text-xs bg-blue-50 text-blue-600 px-2 py-0.5 rounded">
                            {SUBJECT_LABEL[s.subject] ?? s.subject}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-center text-red-600 font-medium">{s.count}</td>
                        <td className="px-4 py-3 text-center text-green-600">{s.masteredCount}</td>
                        <td className="px-4 py-3 text-center">
                          {s.count > 0 ? ((s.masteredCount / s.count) * 100).toFixed(0) : 0}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      {tab === 'practice' && (
        <>
          {practiceItems.length === 0 ? (
            <p className="text-gray-500 py-8 text-center">没有需要重练的错题，继续保持！</p>
          ) : currentPractice ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between text-sm text-gray-500">
                <span>第 {practiceIndex + 1} / {practiceItems.length} 题</span>
                <div className="flex gap-2">
                  <button
                    onClick={handlePrevPractice}
                    disabled={practiceIndex === 0}
                    className="px-3 py-1 rounded border border-gray-300 text-sm disabled:opacity-40 hover:bg-gray-50"
                  >
                    上一题
                  </button>
                  <button
                    onClick={handleNextPractice}
                    disabled={practiceIndex === practiceItems.length - 1}
                    className="px-3 py-1 rounded border border-gray-300 text-sm disabled:opacity-40 hover:bg-gray-50"
                  >
                    下一题
                  </button>
                </div>
              </div>

              <div className="bg-white rounded-xl shadow p-5 space-y-4">
                <div className="flex gap-1">
                  {currentPractice.question.knowledgePoints.map((kp, i) => (
                    <span key={i} className="text-xs bg-blue-50 text-blue-600 px-2 py-0.5 rounded">
                      {kp.knowledgePoint.name}
                    </span>
                  ))}
                </div>
                <div className="text-sm text-gray-800">
                  <MathContent content={currentPractice.question.content} />
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="text-sm text-gray-600 mb-1 block">你的答案：</label>
                    <input
                      type="text"
                      value={practiceAnswer}
                      onChange={(e) => setPracticeAnswer(e.target.value)}
                      placeholder="输入你的答案..."
                      className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                  <button
                    onClick={() => setShowAnswer(true)}
                    className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm hover:bg-blue-700"
                  >
                    查看正确答案
                  </button>
                </div>

                {showAnswer && (
                  <div className="bg-gray-50 rounded-xl p-4 space-y-3">
                    <div className="text-sm">
                      <span className="text-gray-500">你的答案：</span>
                      <span className="text-red-600"><MathContent content={practiceAnswer || '（未输入）'} inline /></span>
                    </div>
                    <div className="text-sm">
                      <span className="text-gray-500">正确答案：</span>
                      <span className="text-green-600">
                        <MathContent content={currentPractice.question.answer.parts.map((p) => p.answer).join('；')} inline />
                      </span>
                    </div>
                    <div className="text-sm">
                      <span className="text-gray-500">上次作答：</span>
                      <span className="text-orange-600"><MathContent content={currentPractice.studentAnswer || '（未作答）'} inline /></span>
                    </div>
                    {currentPractice.aiComment && (
                      <div className="text-sm bg-blue-50 rounded-lg p-2.5 text-blue-800">
                        <span className="text-xs text-blue-500 mr-1">AI 评语：</span>
                        {currentPractice.aiComment}
                      </div>
                    )}
                    <div className="flex gap-2 pt-2">
                      <button
                        onClick={() => handleToggleMastered(currentPractice.id)}
                        className="bg-green-600 text-white px-4 py-1.5 rounded-lg text-sm hover:bg-green-700"
                      >
                        标记已掌握
                      </button>
                      <button
                        onClick={() => { setPracticeAnswer(''); setShowAnswer(false) }}
                        className="bg-white border border-gray-300 text-gray-600 px-4 py-1.5 rounded-lg text-sm hover:bg-gray-50"
                      >
                        重新作答
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          ) : null}
        </>
      )}
    </div>
  )
}
