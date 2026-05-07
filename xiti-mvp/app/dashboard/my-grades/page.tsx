'use client'

import { useEffect, useState, useRef } from 'react'
import Link from 'next/link'
import dynamic from 'next/dynamic'
import { apiGet } from '@/lib/api/client'

const ReactECharts = dynamic(() => import('echarts-for-react'), { ssr: false })

const SUBJECT_LABEL: Record<string, string> = {
  MATHEMATICS: '数学', PHYSICS: '物理', CHEMISTRY: '化学',
  BIOLOGY: '生物', HISTORY: '历史', GEOGRAPHY: '地理',
  POLITICS: '政治', CHINESE: '语文', ENGLISH: '英语',
}

const PENDING_COLOR = '#f59e0b'

interface GradeRecord {
  id: string
  totalScore: number
  fullScore: number
  scoreStatus: string
  createdAt: string
  paper: { title: string; subject: string; totalScore: number }
}

interface ClassAvgItem {
  recordId: string
  paperTitle: string
  paperId: string
  subject: string
  myScore: number
  myFullScore: number
  myScoreRate: number
  classAvgScore: number
  classAvgRate: number
  scoreStatus: string
  createdAt: string
}

type DateRange = '7d' | '30d' | '90d' | 'all'

const DATE_RANGE_OPTIONS: Array<{ value: DateRange; label: string }> = [
  { value: 'all', label: '全部' },
  { value: '7d', label: '近7天' },
  { value: '30d', label: '近30天' },
  { value: '90d', label: '近90天' },
]

function getDateCutoff(range: DateRange): Date | null {
  if (range === 'all') return null
  const now = new Date()
  const days = range === '7d' ? 7 : range === '30d' ? 30 : 90
  now.setDate(now.getDate() - days)
  now.setHours(0, 0, 0, 0)
  return now
}

function SubjectMultiSelect({
  subjects,
  selected,
  onChange,
}: {
  subjects: string[]
  selected: Set<string>
  onChange: (next: Set<string>) => void
}) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [])

  const allSelected = selected.size === 0 || selected.size === subjects.length

  function toggleAll() {
    onChange(allSelected ? new Set() : new Set(subjects))
  }

  function toggleOne(s: string) {
    const next = new Set(selected)
    if (next.has(s)) next.delete(s)
    else next.add(s)
    onChange(next)
  }

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen(!open)}
        className="text-xs border border-gray-200 rounded px-2 py-1 text-gray-600 hover:bg-gray-50 focus:outline-none focus:ring-1 focus:ring-blue-400 flex items-center gap-1"
      >
        学科{selected.size > 0 ? ` (${selected.size})` : ''}
        <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg>
      </button>
      {open && (
        <div className="absolute right-0 top-full mt-1 bg-white border border-gray-200 rounded shadow-lg z-10 py-1 min-w-[120px]">
          <button
            onClick={toggleAll}
            className="w-full text-left px-3 py-1.5 text-xs hover:bg-gray-50 flex items-center gap-2"
          >
            <span className={`w-3.5 h-3.5 rounded border flex items-center justify-center ${allSelected ? 'bg-blue-600 border-blue-600' : 'border-gray-300'}`}>
              {allSelected && <svg className="w-2.5 h-2.5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" /></svg>}
            </span>
            全部
          </button>
          {subjects.map((s) => {
            const checked = selected.has(s)
            return (
              <button
                key={s}
                onClick={() => toggleOne(s)}
                className="w-full text-left px-3 py-1.5 text-xs hover:bg-gray-50 flex items-center gap-2"
              >
                <span className={`w-3.5 h-3.5 rounded border flex items-center justify-center ${checked ? 'bg-blue-600 border-blue-600' : 'border-gray-300'}`}>
                  {checked && <svg className="w-2.5 h-2.5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" /></svg>}
                </span>
                {SUBJECT_LABEL[s] ?? s}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

export default function MyGradesPage() {
  const [records, setRecords] = useState<GradeRecord[]>([])
  const [classAvgData, setClassAvgData] = useState<ClassAvgItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [dateRange, setDateRange] = useState<DateRange>('all')
  const [selectedSubjects, setSelectedSubjects] = useState<Set<string>>(new Set())

  useEffect(() => {
    Promise.all([
      apiGet<GradeRecord[]>('/api/my-grades'),
      apiGet<ClassAvgItem[]>('/api/my-grades/class-avg'),
    ])
      .then(([gradesJson, classAvgJson]) => {
        setRecords(gradesJson.data)
        setClassAvgData(classAvgJson.data)
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false))
  }, [])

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

  if (records.length === 0) {
    return (
      <div className="p-8">
        <h1 className="text-xl font-bold text-gray-800 mb-4">我的成绩</h1>
        <p className="text-gray-500">暂无成绩记录</p>
      </div>
    )
  }

  const allTrendData: ClassAvgItem[] = classAvgData.length > 0 ? classAvgData : records.map((r) => ({
    recordId: r.id,
    paperTitle: r.paper.title,
    paperId: '',
    subject: r.paper.subject,
    myScore: r.totalScore,
    myFullScore: r.fullScore,
    myScoreRate: r.fullScore > 0 ? (r.totalScore / r.fullScore * 100) : 0,
    classAvgScore: 0,
    classAvgRate: 0,
    scoreStatus: r.scoreStatus,
    createdAt: r.createdAt,
  }))

  const allSubjects = [...new Set(allTrendData.map((d) => d.subject))]
  const activeSubjects = selectedSubjects

  const cutoff = getDateCutoff(dateRange)
  const trendData = allTrendData.filter((d) => {
    if (cutoff && new Date(d.createdAt) < cutoff) return false
    if (activeSubjects.size > 0 && !activeSubjects.has(d.subject)) return false
    return true
  })

  const subjectMap = new Map<string, typeof trendData>()
  for (const item of trendData) {
    const list = subjectMap.get(item.subject) ?? []
    list.push(item)
    subjectMap.set(item.subject, list)
  }

  const allPaperTitles = trendData.map((d) => d.paperTitle)

  const subjectColors = ['#3b82f6', '#10b981', '#8b5cf6', '#f59e0b', '#ef4444', '#ec4899']
  const subjectSeries = [...subjectMap.entries()].flatMap(([subject, items]) => {
    const color = subjectColors[allSubjects.indexOf(subject) % subjectColors.length]
    const dataMap = new Map(items.map((d) => [d.paperTitle, d]))
    const base = {
      name: SUBJECT_LABEL[subject] ?? subject,
      type: 'line' as const,
      data: allPaperTitles.map((title) => {
        const val = dataMap.get(title)
        if (!val) return null
        const isPending = val.scoreStatus !== 'FINAL'
        return {
          value: Number(val.myScoreRate.toFixed(1)),
          itemStyle: isPending
            ? { color: '#fff', borderColor: PENDING_COLOR, borderWidth: 2 }
            : { color },
          symbol: isPending ? 'circle' : 'circle',
          symbolSize: isPending ? 10 : 6,
        }
      }),
      smooth: true,
      connectNulls: true,
      itemStyle: { color },
      lineStyle: { width: 2 },
    }
    const classAvgLine = {
      name: `${SUBJECT_LABEL[subject] ?? subject}-班级平均`,
      type: 'line' as const,
      data: allPaperTitles.map((title) => {
        const val = dataMap.get(title)
        return val && val.classAvgRate > 0 ? Number(val.classAvgRate.toFixed(1)) : null
      }),
      smooth: true,
      connectNulls: true,
      itemStyle: { color, opacity: 0.5 },
      lineStyle: { width: 2, type: 'dashed' as const },
    }
    return classAvgData.length > 0 ? [base, classAvgLine] : [base]
  })

  const trendOption = trendData.length > 0 ? {
    tooltip: {
      trigger: 'axis' as const,
      formatter: (params: Array<{ seriesName: string; name: string; value: number | { value: number } | null }>) => {
        let tip = params[0]?.name + '<br/>'
        params.filter((p) => p.value !== null && p.value !== undefined).forEach((p) => {
          const v = typeof p.value === 'object' && p.value !== null ? (p.value as { value: number }).value : p.value
          tip += `${p.seriesName}: ${Number(v).toFixed(1)}%<br/>`
        })
        return tip
      },
    },
    legend: {
      data: [...subjectSeries.map((s) => s.name), '待复核'],
      bottom: 0,
      type: 'scroll' as const,
    },
    grid: { top: 20, right: 20, bottom: 50, left: 50 },
    xAxis: {
      type: 'category' as const,
      data: allPaperTitles.map((t) => t.length > 8 ? t.slice(0, 8) + '…' : t),
      axisLabel: { fontSize: 11, rotate: allPaperTitles.length > 5 ? 30 : 0 },
    },
    yAxis: {
      type: 'value' as const,
      min: 0,
      max: 100,
      axisLabel: { formatter: '{value}%' },
    },
    series: subjectSeries,
  } : null

  const hasAnyData = allTrendData.length >= 2

  return (
    <div className="p-8 space-y-6">
      <h1 className="text-xl font-bold text-gray-800">我的成绩</h1>

      {hasAnyData && (
        <div className="bg-white rounded-xl shadow p-5">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-3">
              <h2 className="text-sm font-semibold text-gray-600">得分率趋势</h2>
              <div className="flex items-center gap-1.5 text-xs text-gray-400">
                <span className="inline-block w-3 h-3 rounded-full border-2 border-amber-400 bg-white" />
                <span>待复核</span>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <select
                value={dateRange}
                onChange={(e) => setDateRange(e.target.value as DateRange)}
                className="text-xs border border-gray-200 rounded px-2 py-1 text-gray-600 focus:outline-none focus:ring-1 focus:ring-blue-400"
              >
                {DATE_RANGE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
              <SubjectMultiSelect
                subjects={allSubjects}
                selected={selectedSubjects}
                onChange={setSelectedSubjects}
              />
            </div>
          </div>
          {trendOption ? (
            <ReactECharts option={trendOption} notMerge style={{ height: 280 }} />
          ) : (
            <div className="flex items-center justify-center h-[280px] text-gray-400 text-sm">
              当前筛选条件下暂无数据
            </div>
          )}
        </div>
      )}

      <div className="bg-white rounded-xl shadow overflow-x-auto">
        <table className="w-full text-sm min-w-[700px]">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-4 py-3 text-left text-gray-600">试卷</th>
              <th className="px-4 py-3 text-center text-gray-600">学科</th>
              <th className="px-4 py-3 text-center text-gray-600">得分</th>
              <th className="px-4 py-3 text-center text-gray-600">满分</th>
              <th className="px-4 py-3 text-center text-gray-600">得分率</th>
              <th className="px-4 py-3 text-center text-gray-600">状态</th>
              <th className="px-4 py-3 text-left text-gray-600">时间</th>
              <th className="px-4 py-3 text-center text-gray-600">操作</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {records.map((r) => {
              const ratio = r.fullScore > 0 ? r.totalScore / r.fullScore : 0
              return (
                <tr key={r.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3">{r.paper.title}</td>
                  <td className="px-4 py-3 text-center">
                    <span className="text-xs bg-blue-50 text-blue-600 px-2 py-0.5 rounded">
                      {SUBJECT_LABEL[r.paper.subject] ?? r.paper.subject}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-center font-medium">{r.totalScore}</td>
                  <td className="px-4 py-3 text-center text-gray-500">{r.fullScore}</td>
                  <td className="px-4 py-3 text-center">
                    <span className={`font-medium ${
                      ratio >= 0.8 ? 'text-green-600' :
                      ratio >= 0.6 ? 'text-yellow-600' : 'text-red-600'
                    }`}>
                      {(ratio * 100).toFixed(1)}%
                    </span>
                  </td>
                  <td className="px-4 py-3 text-center">
                    {r.scoreStatus === 'FINAL' ? (
                      <span className="text-green-600 text-xs bg-green-50 px-2 py-1 rounded">已定稿</span>
                    ) : (
                      <span className="text-yellow-600 text-xs bg-yellow-50 px-2 py-1 rounded">待复核</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-gray-500">
                    {new Date(r.createdAt).toLocaleDateString('zh-CN')}
                  </td>
                  <td className="px-4 py-3 text-center">
                    <Link
                      href={`/dashboard/my-grades/${r.id}`}
                      className="text-blue-600 hover:underline text-xs"
                    >
                      查看详情
                    </Link>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
