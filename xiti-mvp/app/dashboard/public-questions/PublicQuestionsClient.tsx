'use client'

import { useEffect, useState, useCallback } from 'react'
import { Table, Select, InputNumber, Space, Tag, Button, Popconfirm, message, Input, Tooltip, Drawer, Modal, Form } from 'antd'
import { SearchOutlined, PlusOutlined, DeleteOutlined, CheckCircleOutlined, CloseCircleOutlined, EyeOutlined, EditOutlined } from '@ant-design/icons'
import type { ColumnsType } from 'antd/es/table'
import { Role } from '@prisma/client'
import { apiGet, apiPost, apiPut, apiDelete, apiPatch } from '@/lib/api/client'
import MathContent from '@/components/MathContent'

const { Option } = Select

interface School {
  id: number
  name: string
}

interface QuestionBankEntry {
  scopeType: string
  scopeId: string
  addedBy?: string
}

interface Question {
  id: string
  content: string
  contentPlain?: string
  questionType: string
  difficulty: number
  status: string
  subject: string
  answer?: Record<string, unknown>
  explanation?: Record<string, unknown> | null
  source?: string | null
  rejectReason?: string | null
  creator: { name: string; id: string }
  createdAt: string
  questionBanks: QuestionBankEntry[]
  knowledgePoints?: Array<{ knowledgePoint: { id: number; name: string } }>
}

interface Props {
  role?: Role
  schoolId?: number
}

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

const DIFFICULTY_COLOR: Record<number, string> = {
  1: 'green', 2: 'cyan', 3: 'blue', 4: 'orange', 5: 'red',
}

export default function PublicQuestionsClient({ role, schoolId }: Props) {
  const isSuperAdmin = role === 'SUPER_ADMIN'
  const isSchoolAdmin = role === 'SCHOOL_ADMIN'

  const [questions, setQuestions] = useState<Question[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [page, setPage] = useState(1)
  const [schools, setSchools] = useState<School[]>([])
  const [filters, setFilters] = useState<{
    questionType?: string
    difficulty?: number
    q?: string
    bankType?: string
    schoolId?: number
    status?: string
    subject?: string
  }>(isSchoolAdmin ? { bankType: 'PUBLIC' } : {})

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

  const [knowledgePointOptions, setKnowledgePointOptions] = useState<Array<{ id: number; name: string }>>([])
  const [loadingKnowledgePoints, setLoadingKnowledgePoints] = useState(false)

  const loadKnowledgePoints = useCallback(async (subject?: string) => {
    setLoadingKnowledgePoints(true)
    try {
      const params = new URLSearchParams()
      if (subject) params.set('subject', subject)
      const json = await apiGet<Array<{ id: number; name: string; children?: Array<{ id: number; name: string }> }>>(`/api/knowledge-points?${params}`)
      const flatPoints: Array<{ id: number; name: string }> = []
      const flatten = (nodes: Array<{ id: number; name: string; children?: Array<{ id: number; name: string }> }>) => {
        for (const node of nodes) {
          flatPoints.push({ id: node.id, name: node.name })
          if (node.children) flatten(node.children)
        }
      }
      if (Array.isArray(json.data)) flatten(json.data as Array<{ id: number; name: string; children?: Array<{ id: number; name: string }> }>)
      setKnowledgePointOptions(flatPoints)
    } catch {
    } finally {
      setLoadingKnowledgePoints(false)
    }
  }, [])

  useEffect(() => {
    if (isSuperAdmin) {
      apiGet<School[]>('/api/schools').then((json) => setSchools(json.data ?? [])).catch(() => {})
    }
  }, [isSuperAdmin])

  const fetchQuestions = useCallback(async () => {
    setLoading(true)
    setError(null)
    const params = new URLSearchParams({ page: String(page), pageSize: '20' })
    if (filters.bankType) params.set('bankType', filters.bankType)
    if (filters.questionType) params.set('questionType', filters.questionType)
    if (filters.difficulty) params.set('difficulty', String(filters.difficulty))
    if (filters.q) params.set('q', filters.q)
    if (filters.status) params.set('status', filters.status)
    if (filters.subject) params.set('subject', filters.subject)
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

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      setLoading(true)
      setError(null)
      const params = new URLSearchParams({ page: String(page), pageSize: '20' })
      if (filters.bankType) params.set('bankType', filters.bankType)
      if (filters.questionType) params.set('questionType', filters.questionType)
      if (filters.difficulty) params.set('difficulty', String(filters.difficulty))
      if (filters.q) params.set('q', filters.q)
      if (filters.status) params.set('status', filters.status)
      if (filters.subject) params.set('subject', filters.subject)
      try {
        const json = await apiGet<Question[]>(`/api/questions?${params}`)
        if (!cancelled) {
          setQuestions(json.data)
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

  const handleAddToSchoolBank = async (questionId: string) => {
    try {
      const targetSchoolId = isSchoolAdmin ? schoolId : filters.schoolId
      if (!targetSchoolId) {
        message.error('请先选择学校')
        return
      }
      await apiPost('/api/question-bank', { action: 'add-to-school', questionId, schoolId: targetSchoolId })
      message.success('已加入校本题库')
      fetchQuestions()
    } catch (e) {
      message.error(e instanceof Error ? e.message : '操作失败')
    }
  }

  const handleAddToPublicBank = async (questionId: string) => {
    try {
      await apiPost('/api/question-bank', { action: 'add-to-public', questionId })
      message.success('已加入公共题库')
      fetchQuestions()
    } catch (e) {
      message.error(e instanceof Error ? e.message : '操作失败')
    }
  }

  const handleRemoveFromPublicBank = async (questionId: string) => {
    try {
      await apiDelete('/api/question-bank', { action: 'remove-from-public', questionId })
      message.success('已从公共题库移除')
      fetchQuestions()
    } catch (e) {
      message.error(e instanceof Error ? e.message : '操作失败')
    }
  }

  const handleRemoveFromSchoolBank = async (questionId: string) => {
    try {
      const targetSchoolId = isSchoolAdmin ? schoolId : filters.schoolId
      if (!targetSchoolId) return
      await apiDelete('/api/question-bank', { action: 'remove-from-school', questionId, schoolId: targetSchoolId })
      message.success('已从校本题库移除')
      fetchQuestions()
    } catch (e) {
      message.error(e instanceof Error ? e.message : '操作失败')
    }
  }

  const handleDelete = async (id: string) => {
    try {
      await apiDelete(`/api/questions/${id}`)
      message.success('已删除')
      fetchQuestions()
    } catch {}
  }

  const handleApprove = async (id: string) => {
    try {
      await apiPut(`/api/questions/${id}`, { status: 'PUBLISHED' })
      message.success('已通过审核')
      fetchQuestions()
    } catch {}
  }

  const handleReject = async () => {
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
      fetchQuestions()
    } catch {
    } finally {
      setRejecting(false)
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
      subject: q.subject,
      questionType: q.questionType,
      answer: q.answer ? (typeof q.answer === 'string' ? q.answer : JSON.stringify(q.answer, null, 2)) : '',
      explanation: q.explanation ? (typeof q.explanation === 'string' ? q.explanation : JSON.stringify(q.explanation, null, 2)) : '',
      source: q.source || '',
      knowledgePointIds: q.knowledgePoints?.map((kp) => kp.knowledgePoint.id),
    })
    setEditModalOpen(true)
  }

  const handleEditSubmit = async () => {
    if (!editQuestion) return
    try {
      const values = await editForm.validateFields()
      setEditSubmitting(true)

      const payload: Record<string, unknown> = {
        content: values.content,
        difficulty: values.difficulty,
        subject: values.subject,
        questionType: values.questionType,
        source: values.source || undefined,
        knowledgePointIds: values.knowledgePointIds || [],
      }

      if (values.answer) {
        try {
          payload.answer = JSON.parse(values.answer)
        } catch {
          payload.answer = { text: values.answer }
        }
      }

      if (values.explanation) {
        try {
          payload.explanation = JSON.parse(values.explanation)
        } catch {
          payload.explanation = { text: values.explanation }
        }
      }

      await apiPut(`/api/questions/${editQuestion.id}`, payload)
      message.success('题目已更新')
      setEditModalOpen(false)
      fetchQuestions()
    } catch {
    } finally {
      setEditSubmitting(false)
    }
  }

  const isInPublicBank = (q: Question) => q.questionBanks?.some((b) => b.scopeType === 'PUBLIC') ?? false
  const isInSchoolBank = (q: Question) => {
    if (isSchoolAdmin) return q.questionBanks?.some((b) => b.scopeType === 'SCHOOL' && b.scopeId === String(schoolId)) ?? false
    if (isSuperAdmin && filters.schoolId) return q.questionBanks?.some((b) => b.scopeType === 'SCHOOL' && b.scopeId === String(filters.schoolId)) ?? false
    return q.questionBanks?.some((b) => b.scopeType === 'SCHOOL') ?? false
  }

  const getBankDetailTags = (q: Question) => {
    const banks = q.questionBanks ?? []
    const tags: Array<{ label: string; color: string }> = []

    if (banks.some((b) => b.scopeType === 'PUBLIC')) {
      tags.push({ label: '公共', color: 'orange' })
    }

    const schoolBankEntries = banks.filter((b) => b.scopeType === 'SCHOOL')
    if (schoolBankEntries.length > 0) {
      if (isSuperAdmin && schools.length > 0) {
        const schoolNames = schoolBankEntries.map((b) => {
          const school = schools.find((s) => String(s.id) === b.scopeId)
          return school ? school.name : `学校#${b.scopeId}`
        })
        tags.push({ label: `校本(${schoolNames.join(',')})`, color: 'green' })
      } else {
        tags.push({ label: '校本', color: 'green' })
      }
    }

    const personalEntries = banks.filter((b) => b.scopeType === 'PERSONAL')
    if (personalEntries.length > 0) {
      if (q.creator?.name) {
        tags.push({ label: `个人(${q.creator.name})`, color: 'blue' })
      } else {
        tags.push({ label: '个人', color: 'blue' })
      }
    }

    return tags
  }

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
      render: (type: string) => <Tag>{TYPE_LABEL[type] ?? type}</Tag>,
    },
    {
      title: '难度',
      dataIndex: 'difficulty',
      width: 60,
      align: 'center',
      render: (d: number) => <Tag color={DIFFICULTY_COLOR[d]}>{'★'.repeat(d)}</Tag>,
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
      title: '题库归属',
      width: 160,
      render: (_: unknown, q: Question) => (
        <Space wrap size={2}>
          {getBankDetailTags(q).map((t, i) => (
            <Tooltip key={i} title={t.label}>
              <Tag color={t.color} className="text-xs">{t.label}</Tag>
            </Tooltip>
          ))}
        </Space>
      ),
    },
    {
      title: '创建者',
      width: 80,
      render: (_: unknown, q: Question) => q.creator?.name || '-',
    },
    {
      title: '操作',
      width: 260,
      render: (_: unknown, q: Question) => (
        <Space size={0} wrap>
          {isSuperAdmin && q.status === 'PENDING_REVIEW' && (
            <>
              <Popconfirm title="通过此题目的审核？" onConfirm={() => handleApprove(q.id)}>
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
          {isSuperAdmin && (
            <Button size="small" type="link" icon={<EditOutlined />} onClick={() => handleEdit(q)}>编辑</Button>
          )}
          {isSchoolAdmin && !isInSchoolBank(q) && (
            <Button size="small" type="link" icon={<PlusOutlined />} onClick={() => handleAddToSchoolBank(q.id)}>
              加入校本
            </Button>
          )}
          {isSuperAdmin && !isInSchoolBank(q) && filters.schoolId && (
            <Button size="small" type="link" icon={<PlusOutlined />} onClick={() => handleAddToSchoolBank(q.id)}>
              加入校本
            </Button>
          )}
          {isSuperAdmin && !isInPublicBank(q) && (
            <Button size="small" type="link" onClick={() => handleAddToPublicBank(q.id)}>
              加入公共
            </Button>
          )}
          {isInSchoolBank(q) && (
            <Popconfirm title="从校本题库移除？" onConfirm={() => handleRemoveFromSchoolBank(q.id)} okText="移除" cancelText="取消">
              <Button size="small" type="link">移出校本</Button>
            </Popconfirm>
          )}
          {isInPublicBank(q) && isSuperAdmin && (
            <Popconfirm title="从公共题库移除？" onConfirm={() => handleRemoveFromPublicBank(q.id)} okText="移除" cancelText="取消">
              <Button size="small" type="link" danger>移出公共</Button>
            </Popconfirm>
          )}
          {isSuperAdmin && (
            <Popconfirm title="确定删除此题目？" onConfirm={() => handleDelete(q.id)} okText="删除" cancelText="取消">
              <Button size="small" type="link" danger icon={<DeleteOutlined />}>删除</Button>
            </Popconfirm>
          )}
        </Space>
      ),
    },
  ]

  return (
    <div className="p-6">
      <h1 className="text-xl font-bold text-gray-800 mb-4">
        {isSuperAdmin ? '题库管理' : '公共题库'}
      </h1>
      <div className="flex items-center gap-3 flex-wrap mb-4">
        <Input
          placeholder="搜索题目"
          prefix={<SearchOutlined />}
          allowClear
          style={{ width: 200 }}
          onChange={(e) => { setFilters((f) => ({ ...f, q: e.target.value || undefined })); setPage(1) }}
        />
        <Select
          allowClear
          placeholder="题库类型"
          style={{ width: 120 }}
          value={filters.bankType ?? undefined}
          onChange={(v) => { setFilters((f) => ({ ...f, bankType: v || undefined })); setPage(1) }}
        >
          <Option value="PUBLIC">公共题库</Option>
          <Option value="SCHOOL">校本题库</Option>
          <Option value="PERSONAL">个人题库</Option>
        </Select>
        {isSuperAdmin && schools.length > 0 && (
          <Select
            allowClear
            placeholder="按学校筛选"
            style={{ width: 160 }}
            onChange={(v) => { setFilters((f) => ({ ...f, schoolId: v })); setPage(1) }}
          >
            {schools.map((s) => (
              <Option key={s.id} value={s.id}>{s.name}</Option>
            ))}
          </Select>
        )}
        <Select allowClear placeholder="学科" style={{ width: 100 }}
          onChange={(v) => { setFilters((f) => ({ ...f, subject: v })); setPage(1) }}
          options={Object.entries(SUBJECT_LABEL).map(([k, v]) => ({ label: v, value: k }))}
        />
        <Select allowClear placeholder="题型" style={{ width: 120 }}
          onChange={(v) => { setFilters((f) => ({ ...f, questionType: v })); setPage(1) }}>
          <Option value="SINGLE_CHOICE">单选题</Option>
          <Option value="FILL_IN_BLANK">填空题</Option>
          <Option value="SHORT_ANSWER">解答题</Option>
        </Select>
        {isSuperAdmin && (
          <Select allowClear placeholder="状态" style={{ width: 100 }}
            value={filters.status ?? undefined}
            onChange={(v) => { setFilters((f) => ({ ...f, status: v })); setPage(1) }}
            options={Object.entries(STATUS_LABEL).map(([k, v]) => ({ label: v, value: k }))}
          />
        )}
        <InputNumber placeholder="难度 1-5" min={1} max={5} style={{ width: 100 }}
          onChange={(v) => { setFilters((f) => ({ ...f, difficulty: v ?? undefined })); setPage(1) }} />
      </div>

      {error && <div className="text-red-500 text-sm bg-red-50 p-3 rounded mb-4">{error}</div>}

      <Table
        rowKey="id"
        columns={columns}
        dataSource={questions}
        loading={loading}
        pagination={{ current: page, total, pageSize: 20, onChange: (p) => setPage(p), showTotal: (t) => `共 ${t} 题` }}
        locale={{ emptyText: '暂无题目' }}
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
              <Tag color={DIFFICULTY_COLOR[detailQuestion.difficulty]}>{'★'.repeat(detailQuestion.difficulty)}</Tag>
            </div>
            <div>
              <span className="text-gray-500 text-sm">状态：</span>
              <Tag color={detailQuestion.status === 'PUBLISHED' ? 'success' : detailQuestion.status === 'PENDING_REVIEW' ? 'warning' : 'default'}>
                {STATUS_LABEL[detailQuestion.status] ?? detailQuestion.status}
              </Tag>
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
              <p className="text-gray-500 text-sm mb-1">题库归属：</p>
              <Space wrap size={2}>
                {getBankDetailTags(detailQuestion).map((t, i) => (
                  <Tag key={i} color={t.color}>{t.label}</Tag>
                ))}
              </Space>
            </div>
          </div>
        )}
      </Drawer>

      <Modal
        title="驳回题目"
        open={rejectModalOpen}
        onOk={handleReject}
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
            placeholder="请输入驳回原因"
          />
        </div>
      </Modal>

      <Modal
        title="编辑题目"
        open={editModalOpen}
        onOk={handleEditSubmit}
        onCancel={() => { setEditModalOpen(false); setEditQuestion(null) }}
        confirmLoading={editSubmitting}
        okText="保存"
        cancelText="取消"
        width={720}
      >
        <Form form={editForm} layout="vertical" className="mt-4">
          <div className="grid grid-cols-2 gap-4">
            <Form.Item name="subject" label="学科" rules={[{ required: true, message: '请选择学科' }]}>
              <Select
                options={Object.entries(SUBJECT_LABEL).map(([k, v]) => ({ label: v, value: k }))}
                placeholder="请选择学科"
              />
            </Form.Item>
            <Form.Item name="questionType" label="题型" rules={[{ required: true, message: '请选择题型' }]}>
              <Select
                options={Object.entries(TYPE_LABEL).map(([k, v]) => ({ label: v, value: k }))}
                placeholder="请选择题型"
              />
            </Form.Item>
          </div>
          <Form.Item name="content" label="题目内容" rules={[{ required: true, message: '请输入题目内容' }]}>
            <Input.TextArea rows={6} placeholder="请输入题目内容" />
          </Form.Item>
          <Form.Item name="answer" label="答案（JSON 格式）">
            <Input.TextArea rows={4} placeholder='如：{"text": "答案内容"} 或 {"options": ["A", "B"], "correct": 0}' />
          </Form.Item>
          <Form.Item name="explanation" label="解析（JSON 格式）">
            <Input.TextArea rows={4} placeholder='如：{"text": "解析内容"}' />
          </Form.Item>
          <div className="grid grid-cols-2 gap-4">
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
            <Form.Item name="source" label="来源">
              <Input placeholder="题目来源" />
            </Form.Item>
          </div>
          <Form.Item name="knowledgePointIds" label="知识点">
            <Select
              mode="multiple"
              placeholder="请选择知识点"
              options={knowledgePointOptions.map((kp) => ({ label: kp.name, value: kp.id }))}
              loading={loadingKnowledgePoints}
              onFocus={() => { if (knowledgePointOptions.length === 0) loadKnowledgePoints(editQuestion?.subject) }}
            />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  )
}
