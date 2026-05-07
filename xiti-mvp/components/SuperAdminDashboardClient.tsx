'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Tag, Button } from 'antd'
import { CheckCircleOutlined, ArrowRightOutlined, WarningOutlined } from '@ant-design/icons'
import { apiGet } from '@/lib/api/client'

interface SchoolOverview {
  id: number
  name: string
  address: string | null
  userCount: number
  teacherCount: number
  studentCount: number
  questionCount: number
  recordCount: number
}

interface GlobalStats {
  schoolCount: number
  totalUsers: number
  totalQuestions: number
  totalRecords: number
  publicQuestionCount: number
  pendingReviewCount: number
}

interface SystemHealth {
  status: string
  recentErrors: Array<{ time: string; message: string }>
  databaseSize: string
  storageUsage: string
  tableSizes?: Array<{ table: string; size: string; rows: number }>
}

interface DashboardData {
  schoolOverview: SchoolOverview[]
  globalStats: GlobalStats
  systemHealth: SystemHealth
}

export default function SuperAdminDashboardClient({
  schoolCount,
  userCount,
  questionCount,
}: {
  schoolCount: number
  userCount: number
  questionCount: number
}) {
  const [dashboardData, setDashboardData] = useState<DashboardData | null>(null)

  useEffect(() => {
    apiGet<DashboardData>('/api/super-admin/dashboard')
      .then((json) => setDashboardData(json.data))
      .catch(() => {})
  }, [])

  const data = dashboardData ?? {
    schoolOverview: [],
    globalStats: { schoolCount, totalUsers: userCount, totalQuestions: questionCount, totalRecords: 0, publicQuestionCount: 0, pendingReviewCount: 0 },
    systemHealth: { status: 'healthy', recentErrors: [], databaseSize: 'N/A', storageUsage: 'N/A' },
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="学校数" value={data.globalStats.schoolCount} />
        <StatCard label="总用户数" value={data.globalStats.totalUsers} />
        <StatCard label="总题目数" value={data.globalStats.totalQuestions} />
        <StatCard label="公共题库" value={data.globalStats.publicQuestionCount} />
      </div>

      <div className="flex flex-wrap gap-3">
        <Link href="/dashboard/schools" className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm hover:bg-blue-700">
          管理学校
        </Link>
        <Link href="/dashboard/users" className="bg-white border border-gray-300 text-gray-700 px-4 py-2 rounded-lg text-sm hover:bg-gray-50">
          管理用户
        </Link>
        <Link href="/dashboard/public-questions" className="bg-white border border-gray-300 text-gray-700 px-4 py-2 rounded-lg text-sm hover:bg-gray-50">
          题库管理
        </Link>
        <Link href="/dashboard/system" className="bg-white border border-gray-300 text-gray-700 px-4 py-2 rounded-lg text-sm hover:bg-gray-50">
          系统设置
        </Link>
      </div>

      {data.globalStats.pendingReviewCount > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircleOutlined className="text-yellow-500 text-lg" />
            <span className="text-amber-700 font-medium">{data.globalStats.pendingReviewCount} 道题目待审核</span>
          </div>
          <Link href="/dashboard/public-questions">
            <Button type="link" size="small" icon={<ArrowRightOutlined />}>去审核</Button>
          </Link>
        </div>
      )}

      {data.schoolOverview.length > 0 && (
        <div className="bg-white rounded-xl shadow p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-gray-800">各学校数据概览</h2>
            <Link href="/dashboard/schools">
              <Button type="link" size="small" icon={<ArrowRightOutlined />}>查看全部</Button>
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-200">
                  <th className="px-4 py-2 text-left text-gray-600 font-medium">学校</th>
                  <th className="px-4 py-2 text-center text-gray-600 font-medium">教师数</th>
                  <th className="px-4 py-2 text-center text-gray-600 font-medium">学生数</th>
                  <th className="px-4 py-2 text-center text-gray-600 font-medium">题目数</th>
                  <th className="px-4 py-2 text-center text-gray-600 font-medium">批改数</th>
                </tr>
              </thead>
              <tbody>
                {data.schoolOverview.map((school) => (
                  <tr key={school.id} className="border-b border-gray-100 hover:bg-gray-50">
                    <td className="px-4 py-2 font-medium">{school.name}</td>
                    <td className="px-4 py-2 text-center text-gray-600">{school.teacherCount}</td>
                    <td className="px-4 py-2 text-center text-gray-600">{school.studentCount}</td>
                    <td className="px-4 py-2 text-center text-gray-600">{school.questionCount}</td>
                    <td className="px-4 py-2 text-center text-gray-600">{school.recordCount}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="bg-white rounded-xl shadow p-5">
        <h2 className="text-base font-semibold text-gray-800 mb-4">系统健康指标</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-gray-50 rounded-lg p-4">
            <p className="text-sm text-gray-500 mb-1">系统状态</p>
            <div className="flex items-center gap-2">
              <Tag color={data.systemHealth.status === 'healthy' ? 'success' : 'error'}>
                {data.systemHealth.status === 'healthy' ? '正常运行' : '异常'}
              </Tag>
            </div>
          </div>
          <div className="bg-gray-50 rounded-lg p-4">
            <p className="text-sm text-gray-500 mb-1">总批改数</p>
            <p className="text-xl font-bold text-gray-800">{data.globalStats.totalRecords}</p>
          </div>
          <div className="bg-gray-50 rounded-lg p-4">
            <p className="text-sm text-gray-500 mb-1">数据库大小</p>
            <p className="text-xl font-bold text-gray-800">{data.systemHealth.databaseSize}</p>
          </div>
          <div className="bg-gray-50 rounded-lg p-4">
            <p className="text-sm text-gray-500 mb-1">存储用量</p>
            <p className="text-xl font-bold text-gray-800">{data.systemHealth.storageUsage}</p>
          </div>
        </div>
        {data.systemHealth.tableSizes && data.systemHealth.tableSizes.length > 0 && (
          <div className="mt-4">
            <h3 className="text-sm font-medium text-gray-700 mb-2">数据表大小（Top 10）</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-200">
                    <th className="px-3 py-1.5 text-left text-gray-600 font-medium">表名</th>
                    <th className="px-3 py-1.5 text-right text-gray-600 font-medium">大小</th>
                    <th className="px-3 py-1.5 text-right text-gray-600 font-medium">行数</th>
                  </tr>
                </thead>
                <tbody>
                  {data.systemHealth.tableSizes.map((t) => (
                    <tr key={t.table} className="border-b border-gray-100">
                      <td className="px-3 py-1.5 font-mono text-xs">{t.table}</td>
                      <td className="px-3 py-1.5 text-right text-gray-600">{t.size}</td>
                      <td className="px-3 py-1.5 text-right text-gray-600">{t.rows.toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
        {data.systemHealth.recentErrors.length > 0 && (
          <div className="mt-4">
            <h3 className="text-sm font-medium text-gray-700 mb-2 flex items-center gap-1">
              <WarningOutlined className="text-red-500" />
              最近错误
            </h3>
            <div className="space-y-2">
              {data.systemHealth.recentErrors.map((err, i) => (
                <div key={i} className="bg-red-50 p-3 rounded-lg text-sm text-red-600">
                  <span className="text-red-400 text-xs">{err.time}</span> {err.message}
                </div>
              ))}
            </div>
          </div>
        )}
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
