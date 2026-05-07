'use client'

import { useEffect, useState, useMemo } from 'react'
import Link from 'next/link'
import dynamic from 'next/dynamic'
import { apiGet } from '@/lib/api/client'
import MathContent from '@/components/MathContent'

const ReactECharts = dynamic(() => import('echarts-for-react'), { ssr: false })

const SUBJECT_LABEL: Record<string, string> = {
  MATHEMATICS: '数学', PHYSICS: '物理', CHEMISTRY: '化学',
  BIOLOGY: '生物', HISTORY: '历史', GEOGRAPHY: '地理',
  POLITICS: '政治', CHINESE: '语文', ENGLISH: '英语',
}

const SUBJECT_COLOR: Record<string, string> = {
  MATHEMATICS: '#3b82f6',
  PHYSICS: '#ef4444',
  CHEMISTRY: '#22c55e',
  BIOLOGY: '#a855f7',
  HISTORY: '#f97316',
  GEOGRAPHY: '#06b6d4',
  POLITICS: '#eab308',
  CHINESE: '#ec4899',
  ENGLISH: '#6366f1',
}

interface StudentStats {
  examCount: number
  avgScore: string
  wrongCount: number
  pendingReviewCount: number
  recentWrongItems: Array<{
    id: number
    questionId: string
    studentAnswer: string
    score: number
    fullScore: number
    paperTitle: string
    questionContent: string
    knowledgePoints: string[]
  }>
  knowledgePointStats: Array<{
    name: string
    subject: string
    wrong: number
    correct: number
    mastered: number
    masteryRate: number
  }>
}

export default function StudentDashboardClient({ profileId: _profileId }: { profileId: string }) {
  const [stats, setStats] = useState<StudentStats | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selectedSubject, setSelectedSubject] = useState<string>('')

  useEffect(() => {
    apiGet<StudentStats>('/api/student/stats')
      .then((json) => setStats(json.data))
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false))
  }, [])

  const subjectList = useMemo(() => {
    if (!stats) return []
    return [...new Set(stats.knowledgePointStats.map((kp) => kp.subject))]
  }, [stats])

  const activeSubject = selectedSubject || subjectList[0] || ''

  const filteredKps = useMemo(() => {
    if (!stats || !activeSubject) return []
    return stats.knowledgePointStats.filter((kp) => kp.subject === activeSubject)
  }, [stats, activeSubject])

  const radarOption = useMemo(() => {
    if (filteredKps.length === 0) return null
    const sliced = filteredKps.slice(0, 8)
    const color = SUBJECT_COLOR[activeSubject] ?? '#3b82f6'
    return {
      tooltip: {},
      radar: {
        indicator: sliced.map((kp) => ({
          name: kp.name.length > 6 ? kp.name.slice(0, 6) + '…' : kp.name,
          max: 100,
        })),
        shape: 'polygon' as const,
        splitNumber: 4,
      },
      series: [{
        type: 'radar',
        data: [{
          value: sliced.map((kp) => kp.masteryRate),
          name: '掌握率',
          areaStyle: { opacity: 0.2, color },
          lineStyle: { color },
          itemStyle: { color },
        }],
      }],
    }
  }, [filteredKps, activeSubject])

  if (loading) return (
    <div className="flex items-center justify-center h-64">
      <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
    </div>
  )
  if (error || !stats) return (
    <div className="p-4 text-center text-red-500">{error ?? '加载失败'}</div>
  )

  const hasRadar = stats.knowledgePointStats.length > 0
  const hasWrongItems = stats.recentWrongItems.length > 0

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="考试次数" value={stats.examCount} />
        <StatCard label="平均得分率" value={stats.avgScore + '%'} />
        <StatCard label="错题数" value={stats.wrongCount} />
        <StatCard
          label="待复核"
          value={stats.pendingReviewCount}
          highlight={stats.pendingReviewCount > 0}
        />
      </div>

      {stats.pendingReviewCount > 0 && (
        <div className="bg-yellow-50 border border-yellow-200 rounded-xl p-4 flex items-center gap-3">
          <span className="text-yellow-600 text-lg">⚠️</span>
          <div>
            <p className="text-sm text-yellow-800 font-medium">
              你有 {stats.pendingReviewCount} 项成绩待复核确认
            </p>
            <p className="text-xs text-yellow-600 mt-0.5">
              教师完成复核后，成绩将自动更新
            </p>
          </div>
          <Link
            href="/dashboard/my-grades"
            className="ml-auto text-yellow-700 text-sm underline hover:text-yellow-900"
          >
            查看详情
          </Link>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {radarOption && (
          <div className="space-y-6">
            <div className="bg-white rounded-xl shadow p-5">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-sm font-semibold text-gray-600">知识点掌握雷达图</h2>
                <select
                  value={activeSubject}
                  onChange={(e) => setSelectedSubject(e.target.value)}
                  className="text-xs border border-gray-200 rounded px-2 py-1 text-gray-600 focus:outline-none focus:ring-1 focus:ring-blue-400"
                >
                  {subjectList.map((s) => (
                    <option key={s} value={s}>{SUBJECT_LABEL[s] ?? s}</option>
                  ))}
                </select>
              </div>
              <ReactECharts option={radarOption} style={{ height: 280 }} />
            </div>

            {filteredKps.length > 0 && (
              <div className="bg-white rounded-xl shadow p-5">
                <h2 className="text-sm font-semibold text-gray-600 mb-3">
                  {SUBJECT_LABEL[activeSubject] ?? activeSubject} · 知识点掌握详情
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {filteredKps.map((kp) => (
                    <div key={kp.name} className="border border-gray-100 rounded-lg p-3">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-sm font-medium text-gray-700">{kp.name}</span>
                        <span className={`text-xs font-semibold ${
                          kp.masteryRate >= 80 ? 'text-green-600' :
                          kp.masteryRate >= 60 ? 'text-yellow-600' : 'text-red-600'
                        }`}>
                          {kp.masteryRate}%
                        </span>
                      </div>
                      <div className="w-full bg-gray-200 rounded-full h-1.5">
                        <div
                          className={`h-1.5 rounded-full ${
                            kp.masteryRate >= 80 ? 'bg-green-500' :
                            kp.masteryRate >= 60 ? 'bg-yellow-500' : 'bg-red-500'
                          }`}
                          style={{ width: `${kp.masteryRate}%` }}
                        />
                      </div>
                      <div className="flex justify-between text-xs text-gray-400 mt-1">
                        <span>正确 {kp.correct + kp.mastered}</span>
                        <span>错误 {kp.wrong}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {hasWrongItems && (
          <div className="bg-white rounded-xl shadow p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-semibold text-gray-600">最近错题快览</h2>
              <Link href="/dashboard/wrong-book" className="text-xs text-blue-600 hover:underline">
                查看全部 →
              </Link>
            </div>
            <div className="space-y-3">
              {stats.recentWrongItems.map((item) => (
                <div key={item.id} className="border border-gray-100 rounded-lg p-3 hover:bg-gray-50">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-xs text-gray-400">{item.paperTitle}</span>
                    {item.knowledgePoints.map((kp, i) => (
                      <span key={i} className="text-xs bg-blue-50 text-blue-600 px-1.5 py-0.5 rounded">
                        {kp}
                      </span>
                    ))}
                  </div>
                  <div className="text-sm text-gray-800 line-clamp-2">
                    <MathContent content={item.questionContent} inline />
                  </div>
                  <div className="text-xs text-gray-400 mt-1">
                    得分：{item.score}/{item.fullScore}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {!hasRadar && !hasWrongItems && (
          <div className="bg-white rounded-xl shadow p-5 text-center text-gray-400 text-sm">
            暂无学习数据，完成考试后将展示分析图表
          </div>
        )}
      </div>

      <div className="flex flex-wrap gap-3">
        <Link href="/dashboard/my-grades" className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm hover:bg-blue-700">
          查看成绩
        </Link>
        <Link href="/dashboard/wrong-book" className="bg-white border border-gray-300 text-gray-700 px-4 py-2 rounded-lg text-sm hover:bg-gray-50">
          查看错题
        </Link>
      </div>
    </div>
  )
}

function StatCard({ label, value, highlight }: { label: string; value: string | number; highlight?: boolean }) {
  return (
    <div className="bg-white rounded-xl shadow p-5">
      <p className="text-sm text-gray-500 mb-1">{label}</p>
      <p className={`text-2xl font-bold ${highlight ? 'text-yellow-600' : 'text-gray-800'}`}>{value}</p>
    </div>
  )
}
