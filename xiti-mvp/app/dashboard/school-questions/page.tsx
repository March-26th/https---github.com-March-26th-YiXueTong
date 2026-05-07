'use client'

import { useEffect, useState, useCallback } from 'react'
import { Table, Tag, Button, Popconfirm, message, Input, Select, Drawer, Modal, Form } from 'antd'
import { DeleteOutlined, CheckCircleOutlined, CloseCircleOutlined, SearchOutlined, EyeOutlined, EditOutlined } from '@ant-design/icons'
import type { ColumnsType } from 'antd/es/table'
import MathContent from '@/components/MathContent'
import { apiGet, apiPut, apiDelete, apiPatch } from '@/lib/api/client'

const TYPE_LABEL: Record<string, string> = {
  SINGLE_CHOICE: '单选',
  MULTIPLE_CHOICE: '多选',
  FILL_IN_BLANK: '填空',
  CALCULATION: '计算',
  SHORT_ANSWER: '解答',
  ESSAY: '论述',
  COMPREHENSION: '阅读',
}

const STATUS_LABEL: Record<string, string> = {
  PUBLISHED: '已发布',
  PENDING_REVIEW: '待审核',
  DRAFT: '草稿',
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

interface Question {
  id: string
  content: string
  contentPlain?: string
  questionType: string
  difficulty: number
  status: string
  subject: string
  rejectReason?: string | null
  creator: { name: string }
  createdAt: string
  questionBanks: Array<{ scopeType: string; scopeId: string }>
  knowledgePoints?: Array<{ knowledgePoint: { name: string } }>
}

export default function SchoolQuestionsPage() {
  const [questions, setQuestions] = useState<Question[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(false)
  const [page, setPage] = useState(1)
  const [selectedRowKeys, setSelectedRowKeys] = useState<React.Key[]>([])
  const [batchLoading, setBatchLoading] = useState(false)

  const [searchQ, setSearchQ] = useState('')
  const [filterType, setFilterType] = useState<string | undefined>(undefined)
  const [filterStatus, setFilterStatus] = useState<string | undefined>(undefined)
  const [filterSubject, setFilterSubject] = useState<string | undefined>(undefined)

  const [detailOpen, setDetailOpen] = useState(false)
  const [detailQuestion, setDetailQuestion] = useState<Question | null>(null)

  const [rejectModalOpen, setRejectModalOpen] = useState(false)
  const [rejectQuestionId, setRejectQuestionId] = useState<string | null>(null)
  const [rejectReason, setRejectReason] = useState('')
  const [rejecting, setRejecting] = useState(false)

  const [editModalOpen, setEditModalOpen] = useState(false)
  const [editQuestion, setEditQuestion] = useState<Question | null>(null)
  const [editForm] = Form.useForm()
  const [editSubmitting, setEditSubmitting] = useState(false)

  const loadQuestions = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams({ bankType: 'SCHOOL', page: String(page), pageSize: '20' })
      if (searchQ) params.set('q', searchQ)
      if (filterType) params.set('questionType', filterType)
      if (filterStatus) params.set('status', filterStatus)
      if (filterSubject) params.set('subject', filterSubject)
      const json = await apiGet<Question[]>(`/api/questions?${params}`)
      setQuestions(json.data)
      setTotal(json.pagination?.total ?? 0)
    } catch (e) {
      message.error(e instanceof Error ? e.message : '加载失败')
    } finally {
      setLoading(false)
    }
  }, [page, searchQ, filterType, filterStatus, filterSubject])

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      setLoading(true)
      try {
        const params = new URLSearchParams({ bankType: 'SCHOOL', page: String(page), pageSize: '20' })
        if (searchQ) params.set('q', searchQ)
        if (filterType) params.set('questionType', filterType)
        if (filterStatus) params.set('status', filterStatus)
        if (filterSubject) params.set('subject', filterSubject)
        const json = await apiGet<Question[]>(`/api/questions?${params}`)
        if (!cancelled) {
          setQuestions(json.data)
          setTotal(json.pagination?.total ?? 0)
        }
      } catch (e) {
        if (!cancelled) message.error(e instanceof Error ? e.message : '加载失败')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => { cancelled = true }
  }, [page, searchQ, filterType, filterStatus, filterSubject])

  const sortedQuestions = [...questions].sort((a, b) => {
    const order: Record<string, number> = { PENDING_REVIEW: 0, DRAFT: 1, PUBLISHED: 2 }
    return (order[a.status] ?? 3) - (order[b.status] ?? 3)
  })

  const hasSelection = selectedRowKeys.length > 0
  const selectedPendingReview = questions.filter(
    (q) => selectedRowKeys.includes(q.id) && q.status === 'PENDING_REVIEW',
  )

  const doApprove = async (id: string) => {
    try {
      await apiPut(`/api/questions/${id}`, { status: 'PUBLISHED' })
      message.success('已通过审核')
      loadQuestions()
    } catch {}
  }

  const doReject = async () => {
    if (!rejectQuestionId) return
    setRejecting(true)
    try {
      await apiPatch('/api/questions', {
        ids: [rejectQuestionId],
        action: 'reject',
        rejectReason: rejectReason || undefined,
      })
      message.success('已驳回')
      setRejectModalOpen(false)
      setRejectQuestionId(null)
      setRejectReason('')
      loadQuestions()
    } catch {
    } finally {
      setRejecting(false)
    }
  }

  const doDelete = async (id: string): Promise<void> => {
    try {
      await apiDelete(`/api/questions/${id}`)
      message.success('已删除')
      loadQuestions()
    } catch {}
  }

  const handleRemoveFromSchoolBank = async (questionId: string) => {
    try {
      const profileRes = await fetch('/api/auth/profile')
      const profileData = await profileRes.json()
      const schoolId = profileData.data?.schoolId ?? 1
      await apiDelete('/api/question-bank', { action: 'remove-from-school', questionId, schoolId })
      message.success('已从校本题库移除')
      loadQuestions()
    } catch (e) {
      message.error(e instanceof Error ? e.message : '操作失败')
    }
  }

  const handleBatchApprove = async () => {
    const ids = selectedPendingReview.map((q) => q.id)
    if (ids.length === 0) {
      message.info('所选题目中没有待审核项')
      return
    }
    setBatchLoading(true)
    try {
      const json = await apiPatch<{ updated: number }>('/api/questions', { ids, action: 'approve' })
      message.success(`已通过审核 ${json.data.updated} 条题目`)
      setSelectedRowKeys([])
      loadQuestions()
    } catch {
    } finally {
      setBatchLoading(false)
    }
  }

  const handleBatchDelete = async () => {
    setBatchLoading(true)
    try {
      const json = await apiDelete<{ deleted: number }>('/api/questions', { ids: selectedRowKeys })
      message.success(`已删除 ${json.data.deleted} 条题目`)
      setSelectedRowKeys([])
      loadQuestions()
    } catch (e) {
      message.error(e instanceof Error ? e.message : '批量删除失败')
    } finally {
      setBatchLoading(false)
    }
  }

  const handleViewDetail = (q: Question) => {
    setDetailQuestion(q)
    setDetailOpen(true)
  }

  const handleEdit = (q: Question) => {
    setEditQuestion(q)
    editForm.setFieldsValue({
      content: q.content,
      difficulty: q.difficulty,
    })
    setEditModalOpen(true)
  }

  const handleEditSubmit = async () => {
    if (!editQuestion) return
    try {
      const values = await editForm.validateFields()
      setEditSubmitting(true)
      await apiPut(`/api/questions/${editQuestion.id}`, values)
      message.success('题目已更新')
      setEditModalOpen(false)
      loadQuestions()
    } catch {
    } finally {
      setEditSubmitting(false)
    }
  }

  const handleSearch = () => {
    setPage(1)
    loadQuestions()
  }

  const rowSelection = {
    selectedRowKeys,
    onChange: setSelectedRowKeys,
  }

  const isInSchoolBank = (q: Question) => q.questionBanks?.some((b) => b.scopeType === 'SCHOOL') ?? false

  const columns: ColumnsType<Question> = [
    {
      title: '题目',
      dataIndex: 'content',
      width: 280,
      render: (content: string, q: Question) => (
        <div className="flex items-center gap-2">
          <button className="text-blue-600 hover:underline text-left flex-1" onClick={() => handleViewDetail(q)}>
            <div className="max-h-20 overflow-y-auto">
              <MathContent content={content.length > 120 ? content.substring(0, 120) + '...' : content} />
            </div>
          </button>
          <Button size="small" type="text" icon={<EyeOutlined />} onClick={() => handleViewDetail(q)} />
        </div>
      ),
    },
    {
      title: '学科',
      dataIndex: 'subject',
      width: 70,
      align: 'center',
      render: (s: string) => <Tag color="blue">{SUBJECT_LABEL[s] ?? s}</Tag>,
    },
    {
      title: '题型',
      dataIndex: 'questionType',
      width: 70,
      align: 'center',
      render: (type: string) => TYPE_LABEL[type] ?? type,
    },
    {
      title: '难度',
      dataIndex: 'difficulty',
      width: 60,
      align: 'center',
    },
    {
      title: '状态',
      dataIndex: 'status',
      width: 80,
      align: 'center',
      render: (status: string, q: Question) => {
        const colorMap: Record<string, string> = {
          PUBLISHED: 'success',
          PENDING_REVIEW: 'warning',
          DRAFT: 'default',
        }
        return (
          <div>
            <Tag color={colorMap[status] ?? 'default'}>{STATUS_LABEL[status] ?? status}</Tag>
            {q.rejectReason && <div className="text-xs text-red-500 mt-1">已驳回：{q.rejectReason}</div>}
          </div>
        )
      },
    },
    {
      title: '创建者',
      width: 80,
      render: (_: unknown, q: Question) => q.creator?.name || '-',
    },
    {
      title: '操作',
      width: 220,
      render: (_: unknown, q: Question) => (
        <div className="flex items-center gap-1 flex-wrap">
          {q.status === 'PENDING_REVIEW' && (
            <>
              <Popconfirm title="通过此题目的审核？" onConfirm={() => doApprove(q.id)}>
                <Button size="small" type="link" icon={<CheckCircleOutlined />}>通过</Button>
              </Popconfirm>
              <Button
                size="small"
                type="link"
                danger
                icon={<CloseCircleOutlined />}
                onClick={() => { setRejectQuestionId(q.id); setRejectModalOpen(true) }}
              >
                驳回
              </Button>
            </>
          )}
          <Button size="small" type="link" icon={<EditOutlined />} onClick={() => handleEdit(q)}>编辑</Button>
          {q.status !== 'PENDING_REVIEW' && isInSchoolBank(q) && (
            <Popconfirm title="从校本题库移除？" onConfirm={() => handleRemoveFromSchoolBank(q.id)}>
              <Button size="small" type="link">移出校本</Button>
            </Popconfirm>
          )}
          <Popconfirm title="确定删除此题目？" onConfirm={() => doDelete(q.id)}>
            <Button size="small" type="link" danger icon={<DeleteOutlined />}>删除</Button>
          </Popconfirm>
        </div>
      ),
    },
  ]

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-xl font-bold text-gray-800">校本题库</h1>
        <div className="flex items-center gap-2">
          {hasSelection && (
            <>
              <span className="text-sm text-gray-500">已选 {selectedRowKeys.length} 项</span>
              {selectedPendingReview.length > 0 && (
                <Popconfirm
                  title={`确认通过 ${selectedPendingReview.length} 条待审核题目？`}
                  onConfirm={handleBatchApprove}
                >
                  <Button size="small" type="primary" icon={<CheckCircleOutlined />} loading={batchLoading}>
                    批量通过（{selectedPendingReview.length}）
                  </Button>
                </Popconfirm>
              )}
              <Popconfirm
                title={`确定删除 ${selectedRowKeys.length} 条题目？`}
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
          placeholder="搜索题目内容"
          prefix={<SearchOutlined />}
          allowClear
          style={{ width: 200 }}
          value={searchQ}
          onChange={(e) => setSearchQ(e.target.value)}
          onPressEnter={handleSearch}
        />
        <Select
          allowClear
          placeholder="学科"
          style={{ width: 100 }}
          value={filterSubject}
          onChange={(v) => { setFilterSubject(v); setPage(1) }}
          options={Object.entries(SUBJECT_LABEL).map(([k, v]) => ({ label: v, value: k }))}
        />
        <Select
          allowClear
          placeholder="题型"
          style={{ width: 100 }}
          value={filterType}
          onChange={(v) => { setFilterType(v); setPage(1) }}
          options={Object.entries(TYPE_LABEL).map(([k, v]) => ({ label: v, value: k }))}
        />
        <Select
          allowClear
          placeholder="状态"
          style={{ width: 100 }}
          value={filterStatus}
          onChange={(v) => { setFilterStatus(v); setPage(1) }}
          options={Object.entries(STATUS_LABEL).map(([k, v]) => ({ label: v, value: k }))}
        />
        <Button type="primary" icon={<SearchOutlined />} onClick={handleSearch}>搜索</Button>
      </div>

      <Table
        rowKey="id"
        columns={columns}
        dataSource={sortedQuestions}
        loading={loading}
        pagination={{
          current: page,
          total,
          pageSize: 20,
          onChange: (p) => setPage(p),
          showTotal: (t) => `共 ${t} 道题目`,
        }}
        rowSelection={rowSelection}
        locale={{ emptyText: '暂无题目' }}
        rowClassName={(record) =>
          record.status === 'PENDING_REVIEW' ? 'bg-amber-50' : ''
        }
      />

      <Drawer
        title="题目详情"
        open={detailOpen}
        onClose={() => setDetailOpen(false)}
        size="large"
      >
        {detailQuestion && (
          <div className="space-y-4">
            <div>
              <span className="text-gray-500 text-sm">学科：</span>
              <Tag color="blue">{SUBJECT_LABEL[detailQuestion.subject] ?? detailQuestion.subject}</Tag>
              <span className="text-gray-500 text-sm ml-4">题型：</span>
              <Tag>{TYPE_LABEL[detailQuestion.questionType] ?? detailQuestion.questionType}</Tag>
              <span className="text-gray-500 text-sm ml-4">难度：</span>
              <span>{detailQuestion.difficulty}</span>
            </div>
            <div>
              <p className="text-gray-500 text-sm mb-1">题目内容：</p>
              <div className="bg-gray-50 p-4 rounded-lg">
                <MathContent content={detailQuestion.content} />
              </div>
            </div>
            {detailQuestion.rejectReason && (
              <div>
                <p className="text-gray-500 text-sm mb-1">驳回原因：</p>
                <div className="bg-red-50 p-3 rounded-lg text-red-600">{detailQuestion.rejectReason}</div>
              </div>
            )}
            <div>
              <p className="text-gray-500 text-sm mb-1">创建者：</p>
              <span>{detailQuestion.creator?.name || '-'}</span>
            </div>
            <div>
              <p className="text-gray-500 text-sm mb-1">状态：</p>
              <Tag color={detailQuestion.status === 'PUBLISHED' ? 'success' : detailQuestion.status === 'PENDING_REVIEW' ? 'warning' : 'default'}>
                {STATUS_LABEL[detailQuestion.status] ?? detailQuestion.status}
              </Tag>
            </div>
          </div>
        )}
      </Drawer>

      <Modal
        title="驳回题目"
        open={rejectModalOpen}
        onOk={doReject}
        onCancel={() => { setRejectModalOpen(false); setRejectQuestionId(null); setRejectReason('') }}
        confirmLoading={rejecting}
        okText="确认驳回"
        cancelText="取消"
      >
        <div className="mt-4">
          <p className="text-sm text-gray-600 mb-2">请填写驳回意见：</p>
          <Input.TextArea
            rows={4}
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            placeholder="请输入驳回原因，将反馈给题目创建者"
          />
        </div>
      </Modal>

      <Modal
        title="编辑校本题目"
        open={editModalOpen}
        onOk={handleEditSubmit}
        onCancel={() => { setEditModalOpen(false); setEditQuestion(null) }}
        confirmLoading={editSubmitting}
        okText="保存"
        cancelText="取消"
        width={640}
      >
        <Form form={editForm} layout="vertical" className="mt-4">
          <Form.Item name="content" label="题目内容" rules={[{ required: true, message: '请输入题目内容' }]}>
            <Input.TextArea rows={6} placeholder="请输入题目内容" />
          </Form.Item>
          <Form.Item name="difficulty" label="难度" rules={[{ required: true, message: '请选择难度' }]}>
            <Select
              options={[
                { label: '1 - 容易', value: 1 },
                { label: '2 - 较易', value: 2 },
                { label: '3 - 中等', value: 3 },
                { label: '4 - 较难', value: 4 },
                { label: '5 - 困难', value: 5 },
              ]}
            />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  )
}
