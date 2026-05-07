'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Tag, Button } from 'antd'
import { CheckCircleOutlined, ArrowRightOutlined } from '@ant-design/icons'
import MathContent from '@/components/MathContent'
import { apiGet } from '@/lib/api/client'

const TYPE_LABEL: Record<string, string> = {
  SINGLE_CHOICE: '单选',
  MULTIPLE_CHOICE: '多选',
  FILL_IN_BLANK: '填空',
  CALCULATION: '计算',
  SHORT_ANSWER: '解答',
  ESSAY: '论述',
  COMPREHENSION: '阅读',
}

interface PendingQuestion {
  id: string
  content: string
  questionType: string
  createdAt: string
  creator: { name: string }
}

interface ClassGrade {
  className: string
  studentCount: number
  recordCount: number
  avgScore: number
  avgRate: number
}

interface DashboardData {
  teacherCount: number
  studentCount: number
  questionCount: number
  pendingReviewCount: number
  recentPendingQuestions: PendingQuestion[]
  classGradeOverview: ClassGrade[]
}

export default function SchoolAdminDashboardClient({
  teacherCount,
  studentCount,
  questionCount,
  pendingReviewCount,
}: {
  teacherCount: number
  studentCount: number
  questionCount: number
  pendingReviewCount: number
}) {
  const [dashboardData, setDashboardData] = useState<DashboardData | null>(null)

  useEffect(() => {
    apiGet<DashboardData>('/api/school-admin/dashboard')
      .then((json) => setDashboardData(json.data))
      .catch(() => {})
  }, [])

  const data = dashboardData ?? {
    teacherCount,
    studentCount,
    questionCount,
    pendingReviewCount,
    recentPendingQuestions: [],
    classGradeOverview: [],
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="教师数" value={data.teacherCount} />
        <StatCard label="学生数" value={data.studentCount} />
        <StatCard label="全校题目数" value={data.questionCount} />
        <StatCard label="待审核" value={data.pendingReviewCount} highlight={data.pendingReviewCount > 0} />
      </div>

      <div className="flex flex-wrap gap-3">
        <Link href="/dashboard/teachers" className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm hover:bg-blue-700">
          管理教师
        </Link>
        <Link href="/dashboard/students" className="bg-white border border-gray-300 text-gray-700 px-4 py-2 rounded-lg text-sm hover:bg-gray-50">
          管理学生
        </Link>
        <Link href="/dashboard/school-questions" className="bg-white border border-gray-300 text-gray-700 px-4 py-2 rounded-lg text-sm hover:bg-gray-50">
          校本题库
        </Link>
        <Link href="/dashboard/records" className="bg-white border border-gray-300 text-gray-700 px-4 py-2 rounded-lg text-sm hover:bg-gray-50">
          查看成绩
        </Link>
      </div>

      {data.pendingReviewCount > 0 && (
        <div className="bg-white rounded-xl shadow p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-gray-800 flex items-center gap-2">
              <CheckCircleOutlined className="text-yellow-500" />
              最近审核任务
              <Tag color="warning">{data.pendingReviewCount} 道待审核</Tag>
            </h2>
            <Link href="/dashboard/school-questions">
              <Button type="link" size="small" icon={<ArrowRightOutlined />}>查看全部</Button>
            </Link>
          </div>
          {data.recentPendingQuestions.length > 0 ? (
            <div className="space-y-3">
              {data.recentPendingQuestions.map((q) => (
                <div key={q.id} className="flex items-center gap-3 p-3 bg-amber-50 rounded-lg">
                  <div className="flex-1 min-w-0">
                    <div className="text-sm truncate">
                      <MathContent content={q.content.length > 80 ? q.content.substring(0, 80) + '...' : q.content} />
                    </div>
                    <div className="text-xs text-gray-500 mt-1">
                      {TYPE_LABEL[q.questionType] ?? q.questionType} · 提交者：{q.creator?.name || '-'} · {new Date(q.createdAt).toLocaleDateString('zh-CN')}
                    </div>
                  </div>
                  <Link href="/dashboard/school-questions">
                    <Button size="small" type="primary">审核</Button>
                  </Link>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-gray-400">暂无待审核题目</p>
          )}
        </div>
      )}

      {data.classGradeOverview.length > 0 && (
        <div className="bg-white rounded-xl shadow p-5">
          <h2 className="text-base font-semibold text-gray-800 mb-4">班级成绩概览</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-200">
                  <th className="px-4 py-2 text-left text-gray-600 font-medium">排名</th>
                  <th className="px-4 py-2 text-left text-gray-600 font-medium">班级</th>
                  <th className="px-4 py-2 text-left text-gray-600 font-medium">学生数</th>
                  <th className="px-4 py-2 text-left text-gray-600 font-medium">平均分</th>
                  <th className="px-4 py-2 text-left text-gray-600 font-medium">平均得分率</th>
                </tr>
              </thead>
              <tbody>
                {data.classGradeOverview.map((c, i) => (
                  <tr key={c.className} className="border-b border-gray-100 hover:bg-gray-50">
                    <td className="px-4 py-2">
                      <span className={`inline-flex items-center justify-center w-6 h-6 rounded-full text-xs font-bold ${i < 3 ? 'bg-yellow-100 text-yellow-700' : 'bg-gray-100 text-gray-500'}`}>
                        {i + 1}
                      </span>
                    </td>
                    <td className="px-4 py-2 font-medium">{c.className}</td>
                    <td className="px-4 py-2 text-gray-500">{c.studentCount}</td>
                    <td className="px-4 py-2 text-gray-700">{c.avgScore}</td>
                    <td className="px-4 py-2">
                      <div className="flex items-center gap-2">
                        <div className="flex-1 bg-gray-200 rounded-full h-2 max-w-24">
                          <div
                            className="bg-blue-500 h-2 rounded-full"
                            style={{ width: `${Math.min(c.avgRate, 100)}%` }}
                          />
                        </div>
                        <span className={`text-xs font-medium ${c.avgRate >= 70 ? 'text-green-600' : c.avgRate >= 50 ? 'text-yellow-600' : 'text-red-600'}`}>
                          {c.avgRate}%
                        </span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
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
