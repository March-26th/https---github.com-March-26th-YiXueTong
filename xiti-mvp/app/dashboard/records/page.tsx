'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Table, Tag, Button, Popconfirm, message, Input, Select, DatePicker } from 'antd'
import { DeleteOutlined, CheckCircleOutlined, SearchOutlined, DownloadOutlined } from '@ant-design/icons'
import type { ColumnsType } from 'antd/es/table'
import { format } from 'date-fns'
import { apiGet, apiDelete, apiPatch } from '@/lib/api/client'

const { RangePicker } = DatePicker

const SUBJECT_LABEL: Record<string, string> = {
  MATHEMATICS: '数学',
  PHYSICS: '物理',
  CHEMISTRY: '化学',
  BIOLOGY: '生物',
  HISTORY: '历史',
  GEOGRAPHY: '地理',
  POLITICS: '政治',
  CHINESE: '语文',
  ENGLISH: '英语',
}

interface GradeRecord {
  id: string
  studentName: string
  studentNumber?: string
  totalScore: number
  fullScore: number
  status: string
  scoreStatus: string
  gradedAt?: string
  paper: { title: string; subject: string }
}

export default function RecordsPage() {
  const router = useRouter()
  const [records, setRecords] = useState<GradeRecord[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [page, setPage] = useState(1)
  const [selectedRowKeys, setSelectedRowKeys] = useState<React.Key[]>([])
  const [batchLoading, setBatchLoading] = useState(false)
  const [classNames, setClassNames] = useState<string[]>([])
  const [filters, setFilters] = useState<{
    studentName?: string
    paperTitle?: string
    scoreStatus?: string
    dateFrom?: string
    dateTo?: string
    className?: string
    subject?: string
  }>({})

  useEffect(() => {
    fetch('/api/users/class-names')
      .then((r) => r.json())
      .then((json) => { if (json.success) setClassNames(json.data) })
      .catch(() => {})
  }, [])

  const loadRecords = () => {
    setLoading(true)
    setError(null)
    const params = new URLSearchParams({ page: String(page), pageSize: '20' })
    if (filters.studentName) params.set('studentName', filters.studentName)
    if (filters.paperTitle) params.set('paperTitle', filters.paperTitle)
    if (filters.scoreStatus) params.set('scoreStatus', filters.scoreStatus)
    if (filters.dateFrom) params.set('dateFrom', filters.dateFrom)
    if (filters.dateTo) params.set('dateTo', filters.dateTo)
    if (filters.className) params.set('className', filters.className)
    if (filters.subject) params.set('subject', filters.subject)
    apiGet<GradeRecord[]>(`/api/records?${params}`)
      .then((json) => {
        setRecords(json.data)
        setTotal(json.pagination?.total ?? 0)
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      setLoading(true)
      setError(null)
      const params = new URLSearchParams({ page: String(page), pageSize: '20' })
      if (filters.studentName) params.set('studentName', filters.studentName)
      if (filters.paperTitle) params.set('paperTitle', filters.paperTitle)
      if (filters.scoreStatus) params.set('scoreStatus', filters.scoreStatus)
      if (filters.dateFrom) params.set('dateFrom', filters.dateFrom)
      if (filters.dateTo) params.set('dateTo', filters.dateTo)
      if (filters.className) params.set('className', filters.className)
      if (filters.subject) params.set('subject', filters.subject)
      try {
        const json = await apiGet<GradeRecord[]>(`/api/records?${params}`)
        if (!cancelled) {
          setRecords(json.data)
          setTotal(json.pagination?.total ?? 0)
        }
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : '加载失败')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => { cancelled = true }
  }, [page, filters])

  const doDelete = async (id: string): Promise<void> => {
    try {
      await apiDelete(`/api/records/${id}`)
      message.success('已删除')
      loadRecords()
    } catch {}
  }

  const hasSelection = selectedRowKeys.length > 0
  const selectedPendingReview = records.filter(
    (r) => selectedRowKeys.includes(r.id) && r.scoreStatus === 'PENDING_REVIEW',
  )

  const handleBatchDelete = async () => {
    setBatchLoading(true)
    try {
      const json = await apiDelete<{ deleted: number }>('/api/records', { ids: selectedRowKeys })
      message.success(`已删除 ${json.data.deleted} 条记录`)
      setSelectedRowKeys([])
      loadRecords()
    } catch {
    } finally {
      setBatchLoading(false)
    }
  }

  const handleBatchFinalize = async () => {
    const ids = selectedPendingReview.map((r) => r.id)
    if (ids.length === 0) {
      message.info('所选记录中没有待复核项')
      return
    }
    setBatchLoading(true)
    try {
      const json = await apiPatch<{ updated: number }>('/api/records', { ids })
      message.success(`已确认定稿 ${json.data.updated} 条记录`)
      setSelectedRowKeys([])
      loadRecords()
    } catch (e) {
      message.error(e instanceof Error ? e.message : '批量定稿失败')
    } finally {
      setBatchLoading(false)
    }
  }

  const handleExport = () => {
    const params = new URLSearchParams()
    if (filters.studentName) params.set('studentName', filters.studentName)
    if (filters.paperTitle) params.set('paperTitle', filters.paperTitle)
    if (filters.scoreStatus) params.set('scoreStatus', filters.scoreStatus)
    if (filters.dateFrom) params.set('dateFrom', filters.dateFrom)
    if (filters.dateTo) params.set('dateTo', filters.dateTo)
    if (filters.className) params.set('className', filters.className)
    if (filters.subject) params.set('subject', filters.subject)
    window.open(`/api/records/export?${params}`, '_blank')
  }

  const handleSearch = () => {
    setPage(1)
    loadRecords()
  }

  const rowSelection = {
    selectedRowKeys,
    onChange: setSelectedRowKeys,
  }

  const columns: ColumnsType<GradeRecord> = [
    {
      title: '学生',
      render: (_: unknown, r: GradeRecord) => (
        <button
          className="text-blue-600 hover:underline text-left"
          onClick={() => router.push(`/dashboard/records/${r.id}`)}
        >
          {r.studentName}{r.studentNumber ? ` (${r.studentNumber})` : ''}
        </button>
      ),
    },
    { title: '试卷', render: (_: unknown, r: GradeRecord) => r.paper.title },
    {
      title: '学科',
      render: (_: unknown, r: GradeRecord) => (
        <Tag color="blue">{SUBJECT_LABEL[r.paper.subject] ?? r.paper.subject}</Tag>
      ),
    },
    {
      title: '得分',
      render: (_: unknown, r: GradeRecord) => (
        <span className="font-semibold text-blue-600">{r.totalScore} / {r.fullScore}</span>
      ),
    },
    {
      title: '状态',
      render: (_: unknown, r: GradeRecord) =>
        r.scoreStatus === 'PENDING_REVIEW'
          ? <Tag color="warning">待复核</Tag>
          : <Tag color="success">已定稿</Tag>,
    },
    {
      title: '批改时间',
      render: (_: unknown, r: GradeRecord) =>
        r.gradedAt ? format(new Date(r.gradedAt), 'MM-dd HH:mm') : '-',
    },
    {
      title: '操作',
      width: 80,
      render: (_: unknown, r: GradeRecord) => (
        <Popconfirm
          title="删除此成绩记录？"
          description="此操作不可恢复"
          okText="删除"
          okType="danger"
          cancelText="取消"
          onConfirm={() => doDelete(r.id)}
        >
          <Button size="small" danger>删除</Button>
        </Popconfirm>
      ),
    },
  ]

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-xl font-bold text-gray-800">成绩总览</h1>
        <div className="flex items-center gap-2">
          {hasSelection && (
            <>
              <span className="text-sm text-gray-500">已选 {selectedRowKeys.length} 项</span>
              {selectedPendingReview.length > 0 && (
                <Popconfirm
                  title={`确认将 ${selectedPendingReview.length} 条待复核记录定稿？`}
                  onConfirm={handleBatchFinalize}
                >
                  <Button size="small" icon={<CheckCircleOutlined />} loading={batchLoading}>
                    确认定稿（{selectedPendingReview.length}）
                  </Button>
                </Popconfirm>
              )}
              <Popconfirm
                title={`确定删除 ${selectedRowKeys.length} 条记录？`}
                onConfirm={handleBatchDelete}
              >
                <Button size="small" danger icon={<DeleteOutlined />} loading={batchLoading}>批量删除</Button>
              </Popconfirm>
            </>
          )}
        </div>
      </div>

      <div className="flex items-center gap-3 mb-4 flex-wrap">
        <Input
          placeholder="学生姓名"
          prefix={<SearchOutlined />}
          allowClear
          style={{ width: 140 }}
          value={filters.studentName ?? ''}
          onChange={(e) => setFilters((f) => ({ ...f, studentName: e.target.value || undefined }))}
          onPressEnter={handleSearch}
        />
        <Input
          placeholder="试卷名称"
          allowClear
          style={{ width: 140 }}
          value={filters.paperTitle ?? ''}
          onChange={(e) => setFilters((f) => ({ ...f, paperTitle: e.target.value || undefined }))}
          onPressEnter={handleSearch}
        />
        <Select
          allowClear
          placeholder="班级"
          style={{ width: 120 }}
          value={filters.className ?? undefined}
          onChange={(v) => setFilters((f) => ({ ...f, className: v }))}
          options={classNames.map((c) => ({ label: c, value: c }))}
        />
        <Select
          allowClear
          placeholder="学科"
          style={{ width: 100 }}
          value={filters.subject ?? undefined}
          onChange={(v) => setFilters((f) => ({ ...f, subject: v }))}
          options={Object.entries(SUBJECT_LABEL).map(([k, v]) => ({ label: v, value: k }))}
        />
        <Select
          allowClear
          placeholder="成绩状态"
          style={{ width: 110 }}
          value={filters.scoreStatus ?? undefined}
          onChange={(v) => setFilters((f) => ({ ...f, scoreStatus: v }))}
          options={[
            { label: '待复核', value: 'PENDING_REVIEW' },
            { label: '已定稿', value: 'FINAL' },
          ]}
        />
        <RangePicker
          placeholder={['开始日期', '结束日期']}
          onChange={(_dates, dateStrings) => {
            setFilters((f) => ({
              ...f,
              dateFrom: dateStrings[0] || undefined,
              dateTo: dateStrings[1] || undefined,
            }))
          }}
        />
        <Button type="primary" icon={<SearchOutlined />} onClick={handleSearch}>搜索</Button>
        <Button icon={<DownloadOutlined />} onClick={handleExport}>导出 CSV</Button>
      </div>

      {error && (
        <div className="text-red-500 text-sm bg-red-50 p-3 rounded mb-4">{error}</div>
      )}

      <Table
        rowKey="id"
        columns={columns}
        dataSource={records}
        loading={loading}
        pagination={{ current: page, total, pageSize: 20, onChange: (p) => setPage(p), showTotal: (t) => `共 ${t} 条` }}
        rowSelection={rowSelection}
        locale={{ emptyText: '暂无成绩记录' }}
      />
    </div>
  )
}
