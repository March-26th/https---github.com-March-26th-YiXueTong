'use client'

import { useState, useEffect, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import {
  Table, Button, Select, InputNumber, Space, Popconfirm, Tag,
  message, Drawer, Badge, InputNumber as AntInputNumber, Input,
} from 'antd'
import { PlusOutlined, ShoppingCartOutlined, DeleteOutlined, SearchOutlined, SendOutlined } from '@ant-design/icons'
import type { ColumnsType } from 'antd/es/table'
import { Role } from '@prisma/client'
import { useCartStore } from '@/store/cartStore'
import MathContent from '@/components/MathContent'
import ComprehensionRenderer from '@/components/ComprehensionRenderer'
import { apiGet, apiDelete, apiPost } from '@/lib/api/client'

const { Option } = Select

interface Question {
  id: string
  subject: string
  questionType: string
  content: string
  difficulty: number
  status: string
  createdAt: string
  knowledgePoints: Array<{ knowledgePoint: { id: number; name: string } }>
  questionBanks: Array<{ scopeType: string; scopeId: string }>
  answer?: object
}

const TYPE_LABEL: Record<string, string> = {
  SINGLE_CHOICE: '单选',
  MULTIPLE_CHOICE: '多选',
  FILL_IN_BLANK: '填空',
  SHORT_ANSWER: '解答',
  ESSAY: '论述',
  COMPREHENSION: '综合',
}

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

const STATUS_LABEL: Record<string, { text: string; color: string }> = {
  DRAFT: { text: '草稿', color: 'default' },
  PENDING_REVIEW: { text: '审核中', color: 'processing' },
  PUBLISHED: { text: '已发布', color: 'success' },
}

const BANK_LABEL: Record<string, { text: string; color: string }> = {
  PERSONAL: { text: '个人', color: 'blue' },
  SCHOOL: { text: '校本', color: 'green' },
  PUBLIC: { text: '公共', color: 'orange' },
}

const DIFFICULTY_COLOR: Record<number, string> = {
  1: 'green', 2: 'cyan', 3: 'blue', 4: 'orange', 5: 'red',
}

interface Props {
  role?: Role
}

export default function QuestionList({ role }: Props) {
  const router = useRouter()
  const { items, addItem, removeItem, updateScore, totalScore } = useCartStore()
  const [questions, setQuestions] = useState<Question[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [page, setPage] = useState(1)
  const [filters, setFilters] = useState<{ subject?: string; questionType?: string; difficulty?: number; q?: string; bankType?: string }>({})
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [selectedRowKeys, setSelectedRowKeys] = useState<React.Key[]>([])
  const [batchLoading, setBatchLoading] = useState(false)

  const fetchQuestions = useCallback(async () => {
    setLoading(true)
    setError(null)
    const params = new URLSearchParams({ page: String(page), pageSize: '20' })
    if (filters.subject) params.set('subject', filters.subject)
    if (filters.questionType) params.set('questionType', filters.questionType)
    if (filters.difficulty) params.set('difficulty', String(filters.difficulty))
    if (filters.q) params.set('q', filters.q)
    if (filters.bankType) params.set('bankType', filters.bankType)
    try {
      const json = await apiGet<Question[]>(`/api/questions?${params}`)
      setQuestions(json.data)
      setTotal(json.pagination?.total ?? 0)
    } catch (e) {
      setError(e instanceof Error ? e.message : '加载失败')
    } finally {
      setLoading(false)
    }
  }, [page, filters])

  useEffect(() => { fetchQuestions() }, [fetchQuestions])

  const handleDelete = async (id: string) => {
    try {
      await apiDelete(`/api/questions/${id}`)
      message.success('已删除')
      fetchQuestions()
    } catch {
    }
  }

  const handleBatchAddToCart = () => {
    const selected = questions.filter((q) => selectedRowKeys.includes(q.id) && !inCart(q.id))
    for (const row of selected) {
      addItem({
        id: row.id,
        content: row.content,
        questionType: row.questionType,
        difficulty: row.difficulty,
        isObjective: row.questionType === 'SINGLE_CHOICE' || row.questionType === 'MULTIPLE_CHOICE' || row.questionType === 'FILL_IN_BLANK',
      })
    }
    message.success(`已加入 ${selected.length} 道题到试题篮`)
    setSelectedRowKeys([])
  }

  const handleBatchDelete = async () => {
    setBatchLoading(true)
    try {
      const json = await apiDelete<{ deleted: number }>('/api/questions', { ids: selectedRowKeys })
      message.success(`已删除 ${json.data.deleted} 道题`)
      setSelectedRowKeys([])
      fetchQuestions()
    } catch {
    } finally {
      setBatchLoading(false)
    }
  }

  const handleSubmitReview = async (id: string) => {
    try {
      await apiPost(`/api/questions/${id}`, { action: 'submit-review' })
      message.success('已提交审核')
      fetchQuestions()
    } catch {
    }
  }

  const inCart = (id: string) => items.some((i) => i.id === id)

  const hasSelection = selectedRowKeys.length > 0
  const selectedNotInCart = questions.filter(
    (q) => selectedRowKeys.includes(q.id) && !inCart(q.id),
  ).length

  const getBankTags = (question: Question) => {
    const banks = question.questionBanks ?? []
    const tags: Array<{ text: string; color: string }> = []
    if (banks.some((b) => b.scopeType === 'PUBLIC')) tags.push(BANK_LABEL.PUBLIC)
    if (banks.some((b) => b.scopeType === 'SCHOOL')) tags.push(BANK_LABEL.SCHOOL)
    if (banks.some((b) => b.scopeType === 'PERSONAL')) tags.push(BANK_LABEL.PERSONAL)
    return tags
  }

  const columns: ColumnsType<Question> = [
    {
      title: '题目内容',
      dataIndex: 'content',
      render: (text: string, record: Question) => (
        <div className="line-clamp-2">
          {record.questionType === 'COMPREHENSION' && record.answer ? (
            <ComprehensionRenderer
              content={text}
              parts={(record.answer as { parts: Array<{ order: number; subContent?: string; answer: string; subType?: string; score?: number }> })?.parts ?? []}
              inline
            />
          ) : (
            <MathContent content={text} />
          )}
        </div>
      ),
    },
    {
      title: '题型',
      dataIndex: 'questionType',
      width: 70,
      render: (t: string) => <Tag>{TYPE_LABEL[t] ?? t}</Tag>,
    },
    {
      title: '难度',
      dataIndex: 'difficulty',
      width: 70,
      render: (d: number) => <Tag color={DIFFICULTY_COLOR[d]}>{'★'.repeat(d)}</Tag>,
    },
    {
      title: '知识点',
      width: 150,
      render: (_: unknown, row: Question) => (
        <Space wrap size={2}>
          {row.knowledgePoints.map(({ knowledgePoint: kp }) => (
            <Tag key={kp.id} color="purple" className="text-xs">{kp.name}</Tag>
          ))}
        </Space>
      ),
    },
    {
      title: '题库',
      width: 120,
      render: (_: unknown, row: Question) => (
        <Space wrap size={2}>
          {getBankTags(row).map((t, i) => (
            <Tag key={i} color={t.color} className="text-xs">{t.text}</Tag>
          ))}
        </Space>
      ),
    },
    {
      title: '状态',
      dataIndex: 'status',
      width: 80,
      render: (s: string) => {
        const info = STATUS_LABEL[s]
        return info ? <Tag color={info.color}>{info.text}</Tag> : <Tag>{s}</Tag>
      },
    },
    {
      title: '操作',
      width: 220,
      render: (_: unknown, row: Question) => (
        <Space>
          <Button
            size="small"
            type={inCart(row.id) ? 'default' : 'primary'}
            icon={<PlusOutlined />}
            disabled={inCart(row.id)}
            onClick={() => {
              addItem({
                id: row.id,
                content: row.content,
                questionType: row.questionType,
                difficulty: row.difficulty,
                isObjective: row.questionType === 'SINGLE_CHOICE' || row.questionType === 'MULTIPLE_CHOICE' || row.questionType === 'FILL_IN_BLANK',
              })
              message.success('已加入试题篮')
            }}
          >
            {inCart(row.id) ? '已加入' : '加入试题篮'}
          </Button>
          <Button size="small" onClick={() => router.push(`/dashboard/questions/${row.id}/edit`)}>
            编辑
          </Button>
          {row.status === 'DRAFT' && (
            <Popconfirm
              title="提交至校本审核？"
              description="提交后状态将变为审核中"
              okText="提交"
              cancelText="取消"
              onConfirm={() => handleSubmitReview(row.id)}
            >
              <Button size="small" icon={<SendOutlined />}>审核</Button>
            </Popconfirm>
          )}
          <Popconfirm title="确认删除？" onConfirm={() => handleDelete(row.id)} okText="删除" cancelText="取消">
            <Button size="small" danger>删除</Button>
          </Popconfirm>
        </Space>
      ),
    },
  ]

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3 flex-wrap">
        <Input
          placeholder="搜索题目"
          prefix={<SearchOutlined />}
          allowClear
          style={{ width: 200 }}
          onChange={(e) => { setFilters((f) => ({ ...f, q: e.target.value || undefined })); setPage(1) }}
        />
        <Select allowClear placeholder="学科" style={{ width: 100 }}
          value={filters.subject}
          options={Object.entries(SUBJECT_LABEL).map(([k, v]) => ({ label: v, value: k }))}
          onChange={(v) => { setFilters((f) => ({ ...f, subject: v })); setPage(1) }}
        />
        <Select allowClear placeholder="题型" style={{ width: 120 }}
          value={filters.questionType}
          options={Object.entries(TYPE_LABEL).map(([k, v]) => ({ label: `${v}题`, value: k }))}
          onChange={(v) => { setFilters((f) => ({ ...f, questionType: v })); setPage(1) }}
        />
        <InputNumber placeholder="难度 1-5" min={1} max={5} style={{ width: 100 }}
          onChange={(v) => { setFilters((f) => ({ ...f, difficulty: v ?? undefined })); setPage(1) }} />
        <Select allowClear placeholder="题库类型" style={{ width: 120 }}
          onChange={(v) => { setFilters((f) => ({ ...f, bankType: v })); setPage(1) }}>
          <Option value="PERSONAL">个人题库</Option>
          <Option value="SCHOOL">校本题库</Option>
          <Option value="PUBLIC">公共题库</Option>
        </Select>

        {hasSelection && (
          <>
            <span className="text-sm text-gray-500">已选 {selectedRowKeys.length} 项</span>
            <Button
              size="small"
              type="primary"
              icon={<ShoppingCartOutlined />}
              disabled={selectedNotInCart === 0}
              onClick={handleBatchAddToCart}
            >
              加入试题篮{selectedNotInCart > 0 ? `（${selectedNotInCart}）` : ''}
            </Button>
            <Popconfirm
              title={`确认删除 ${selectedRowKeys.length} 道题？`}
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

        <div className="flex-1" />
        <Badge count={items.length} offset={[-4, 4]}>
          <Button icon={<ShoppingCartOutlined />} onClick={() => setDrawerOpen(true)}>
            试题篮
          </Button>
        </Badge>
        {role === 'TEACHER' || role === 'SUPER_ADMIN' ? (
          <Button type="primary" icon={<PlusOutlined />}
            onClick={() => router.push('/dashboard/questions/new')}>
            新建题目
          </Button>
        ) : null}
      </div>

      {error && (
        <div className="text-red-500 text-sm bg-red-50 p-3 rounded">{error}</div>
      )}

      {!error && !loading && questions.length === 0 && (
        <div className="text-gray-400 text-center py-8">暂无题目数据</div>
      )}

      <Table
        rowKey="id"
        columns={columns}
        dataSource={questions}
        loading={loading}
        rowSelection={{ selectedRowKeys, onChange: (keys) => setSelectedRowKeys(keys) }}
        pagination={{ current: page, total, pageSize: 20, onChange: (p) => { setPage(p); setSelectedRowKeys([]) }, showTotal: (t) => `共 ${t} 题` }}
      />

      <Drawer
        title={`试题篮（${items.length} 题，共 ${totalScore()} 分）`}
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        size="default"
        footer={
          <Space className="w-full justify-end">
            <span className="text-gray-500 text-sm">总分：{totalScore()} 分</span>
            <Button
              type="primary"
              disabled={items.length === 0}
              onClick={() => { setDrawerOpen(false); router.push('/dashboard/compose') }}
            >
              去组卷
            </Button>
          </Space>
        }
      >
        {items.length === 0 ? (
          <p className="text-gray-400 text-center mt-8">试题篮为空</p>
        ) : (
          <div className="space-y-3">
            {items.map((item, idx) => (
              <div key={item.id} className="border rounded-lg p-3 bg-gray-50">
                <div className="flex items-start justify-between gap-2">
                  <span className="text-xs text-gray-400 shrink-0">#{idx + 1}</span>
                  <div className="flex-1 line-clamp-2">
                    <MathContent content={item.content} />
                  </div>
                  <Button
                    size="small" type="text" danger icon={<DeleteOutlined />}
                    onClick={() => removeItem(item.id)}
                  />
                </div>
                <div className="flex items-center gap-2 mt-2">
                  <Tag>{TYPE_LABEL[item.questionType] ?? item.questionType}</Tag>
                  <span className="text-xs text-gray-500">分值：</span>
                  <AntInputNumber
                    size="small" min={0} max={100} value={item.score} style={{ width: 64 }}
                    onChange={(v) => updateScore(item.id, v ?? 0)}
                  />
                  <span className="text-xs text-gray-400">分</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </Drawer>
    </div>
  )
}
