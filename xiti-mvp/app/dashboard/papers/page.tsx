'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { Table, Button, Tag, Popconfirm, Modal, message } from 'antd'
import { DeleteOutlined } from '@ant-design/icons'
import type { ColumnsType } from 'antd/es/table'
import { format } from 'date-fns'
import { apiGet, apiDelete } from '@/lib/api/client'

interface Paper {
  id: string
  title: string
  subject: string
  totalScore: number
  createdAt: string
  creator: { name: string }
  _count: { paperQuestions: number }
}

const SUBJECT_LABEL: Record<string, string> = {
  MATHEMATICS: '数学', PHYSICS: '物理', CHEMISTRY: '化学',
  BIOLOGY: '生物', HISTORY: '历史', GEOGRAPHY: '地理',
  POLITICS: '政治', CHINESE: '语文', ENGLISH: '英语',
}

export default function PapersPage() {
  const router = useRouter()
  const [papers, setPapers] = useState<Paper[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [page, setPage] = useState(1)
  const [selectedRowKeys, setSelectedRowKeys] = useState<React.Key[]>([])
  const [batchLoading, setBatchLoading] = useState(false)

  const loadPapers = () => {
    setLoading(true)
    setError(null)
    apiGet<Paper[]>(`/api/papers?page=${page}&pageSize=20`)
      .then((json) => {
        setPapers(json.data)
        setTotal(json.pagination?.total ?? 0)
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false))
  }

  useEffect(() => { loadPapers() }, [page])

  const doDelete = async (id: string, force: boolean): Promise<void> => {
    const url = force ? `/api/papers/${id}?force=true` : `/api/papers/${id}`
    try {
      await apiDelete(url)
      message.success('已删除')
      loadPapers()
    } catch (e) {
      if (e instanceof Error && e.message.includes('成绩记录')) {
        Modal.confirm({
          title: '试卷已有答卷成绩',
          content: e.message + '，删除将一并清除这些成绩。确定继续？',
          okText: '强制删除',
          okType: 'danger',
          cancelText: '取消',
          onOk: () => doDelete(id, true),
        })
        return
      }
    }
  }

  const handleBatchDelete = async () => {
    setBatchLoading(true)
    try {
      const json = await apiDelete<{ deleted: number }>('/api/papers', { ids: selectedRowKeys })
      message.success(`已删除 ${json.data.deleted} 份试卷`)
      setSelectedRowKeys([])
      loadPapers()
    } catch (e) {
      if (e instanceof Error && e.message.includes('成绩记录')) {
        Modal.confirm({
          title: '部分试卷已有答卷成绩',
          content: e.message + '，删除将一并清除这些成绩。确定继续？',
          okText: '强制删除',
          okType: 'danger',
          cancelText: '取消',
          onOk: () => handleBatchForceDelete(),
        })
        return
      }
    } finally {
      setBatchLoading(false)
    }
  }

  const handleBatchForceDelete = async () => {
    setBatchLoading(true)
    try {
      const json = await apiDelete<{ deleted: number }>('/api/papers', { ids: selectedRowKeys, force: true })
      message.success(`已删除 ${json.data.deleted} 份试卷`)
      setSelectedRowKeys([])
      loadPapers()
    } catch {
      // apiDelete already shows message.error
    } finally {
      setBatchLoading(false)
    }
  }

  const hasSelection = selectedRowKeys.length > 0

  const columns: ColumnsType<Paper> = [
    {
      title: '试卷标题',
      dataIndex: 'title',
      render: (text: string, row: Paper) => (
        <button
          className="text-blue-600 hover:underline text-left"
          onClick={() => router.push(`/dashboard/papers/${row.id}`)}
        >
          {text}
        </button>
      ),
    },
    {
      title: '学科',
      dataIndex: 'subject',
      width: 80,
      render: (s: string) => <Tag color="blue">{SUBJECT_LABEL[s] ?? s}</Tag>,
    },
    {
      title: '题数',
      width: 70,
      render: (_: unknown, row: Paper) => row._count.paperQuestions,
    },
    { title: '总分', dataIndex: 'totalScore', width: 70 },
    {
      title: '创建人',
      width: 90,
      render: (_: unknown, row: Paper) => row.creator.name,
    },
    {
      title: '创建时间',
      dataIndex: 'createdAt',
      width: 130,
      render: (d: string) => format(new Date(d), 'MM-dd HH:mm'),
    },
    {
      title: '操作',
      width: 80,
      render: (_: unknown, row: Paper) => (
        <Popconfirm
          title="删除此试卷？"
          description="此操作不可恢复"
          okText="删除"
          okType="danger"
          cancelText="取消"
          onConfirm={() => doDelete(row.id, false)}
        >
          <Button size="small" danger>删除</Button>
        </Popconfirm>
      ),
    },
  ]

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-3">
          <h1 className="text-xl font-bold text-gray-800">试卷列表</h1>
          {hasSelection && (
            <>
              <span className="text-sm text-gray-500">已选 {selectedRowKeys.length} 项</span>
              <Popconfirm
                title={`确认删除 ${selectedRowKeys.length} 份试卷？`}
                description="此操作不可恢复"
                okText="删除"
                okType="danger"
                cancelText="取消"
                onConfirm={handleBatchDelete}
              >
                <Button size="small" danger icon={<DeleteOutlined />} loading={batchLoading}>
                  批量删除
                </Button>
              </Popconfirm>
            </>
          )}
        </div>
        <Button type="primary" onClick={() => router.push('/dashboard/questions')}>
          去选题组卷
        </Button>
      </div>

      {error && (
        <div className="text-red-500 text-sm bg-red-50 p-3 rounded mb-4">{error}</div>
      )}

      <Table
        rowKey="id"
        columns={columns}
        dataSource={papers}
        loading={loading}
        rowSelection={{ selectedRowKeys, onChange: (keys) => setSelectedRowKeys(keys) }}
        pagination={{ current: page, total, pageSize: 20, onChange: (p) => setPage(p), showTotal: (t) => `共 ${t} 份` }}
        locale={{ emptyText: '暂无试卷' }}
      />
    </div>
  )
}
