'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { Table, Button, Popconfirm, message, Space, Tag, Tabs, Modal, Form, Select, Input } from 'antd'
import { PlusOutlined, SwapOutlined, StopOutlined, CheckCircleOutlined, DeleteOutlined, ArrowLeftOutlined } from '@ant-design/icons'
import type { ColumnsType } from 'antd/es/table'
import { apiGet, apiPost, apiPut, apiPatch } from '@/lib/api/client'

const SUBJECT_LABEL: Record<string, string> = {
  MATHEMATICS: '数学', PHYSICS: '物理', CHEMISTRY: '化学',
  BIOLOGY: '生物', HISTORY: '历史', GEOGRAPHY: '地理',
  POLITICS: '政治', CHINESE: '语文', ENGLISH: '英语',
}

const SUBJECT_OPTIONS = Object.entries(SUBJECT_LABEL).map(([value, label]) => ({ value, label }))

const ENROLL_STATUS_LABEL: Record<string, string> = {
  STUDYING: '在读',
  SUSPENDED: '休学',
  WITHDRAWN: '退学',
}

const ENROLL_STATUS_COLOR: Record<string, string> = {
  STUDYING: 'green',
  SUSPENDED: 'orange',
  WITHDRAWN: 'default',
}

interface StudentItem {
  id: string
  name: string
  studentNumber: string | null
  phone: string | null
  disabled: boolean
  enrollmentStatus: string
  createdAt: string
}

interface TeacherItem {
  teacherId: string
  teacherName: string
  subject: string
}

interface TeacherClassItem extends TeacherItem {
  id: number
}

interface ClassDetail {
  id: number
  schoolId: number
  name: string
  headTeacherId: string | null
  headTeacherName: string | null
  students: StudentItem[]
  teachers: TeacherItem[]
}

interface TeacherOption {
  id: string
  name: string
}

interface ClassOption {
  name: string
}

export default function ClassDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const router = useRouter()
  const [classId, setClassId] = useState<string>('')
  const [detail, setDetail] = useState<ClassDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [transferModalOpen, setTransferModalOpen] = useState(false)
  const [transferStudentId, setTransferStudentId] = useState<string>('')
  const [transferForm] = Form.useForm()
  const [transferSubmitting, setTransferSubmitting] = useState(false)
  const [classOptions, setClassOptions] = useState<ClassOption[]>([])

  const [addTeacherModalOpen, setAddTeacherModalOpen] = useState(false)
  const [addTeacherForm] = Form.useForm()
  const [addTeacherSubmitting, setAddTeacherSubmitting] = useState(false)
  const [teacherOptions, setTeacherOptions] = useState<TeacherOption[]>([])

  const [submitting, setSubmitting] = useState<string | null>(null)

  useEffect(() => {
    params.then((p) => setClassId(p.id))
  }, [params])

  const loadDetail = async () => {
    if (!classId) return
    setLoading(true)
    setError(null)
    try {
      const json = await apiGet<ClassDetail>(`/api/classes/${classId}`)
      setDetail(json.data)
    } catch (e) {
      setError(e instanceof Error ? e.message : '加载失败')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (classId) loadDetail()
  }, [classId])

  const loadClassOptions = async () => {
    try {
      const json = await apiGet<{ name: string }[]>('/api/classes')
      setClassOptions(json.data)
    } catch {}
  }

  const loadTeacherOptions = async () => {
    try {
      const json = await apiGet<TeacherOption[]>('/api/users?role=TEACHER&pageSize=200')
      setTeacherOptions(json.data)
    } catch {}
  }

  const handleTransfer = (studentId: string) => {
    setTransferStudentId(studentId)
    transferForm.resetFields()
    loadClassOptions()
    setTransferModalOpen(true)
  }

  const handleTransferSubmit = async () => {
    try {
      const values = await transferForm.validateFields()
      setTransferSubmitting(true)
      await apiPatch(`/api/classes/${classId}`, {
        action: 'transfer',
        studentId: transferStudentId,
        targetClassName: values.targetClassName,
      })
      message.success('转班成功')
      setTransferModalOpen(false)
      loadDetail()
    } catch {
    } finally {
      setTransferSubmitting(false)
    }
  }

  const handleUpdateStatus = async (studentId: string, newStatus: string) => {
    setSubmitting(studentId)
    try {
      await apiPatch(`/api/classes/${classId}`, {
        action: 'updateStatus',
        studentId,
        enrollmentStatus: newStatus,
      })
      message.success('状态已更新')
      loadDetail()
    } catch {
    } finally {
      setSubmitting(null)
    }
  }

  const handleRemoveStudent = async (studentId: string, deleteStudent: boolean) => {
    setSubmitting(studentId)
    try {
      await apiPatch(`/api/classes/${classId}`, {
        action: 'removeFromClass',
        studentId,
        deleteStudent,
      })
      message.success(deleteStudent ? '已删除' : '已移出班级')
      loadDetail()
    } catch {
    } finally {
      setSubmitting(null)
    }
  }

  const handleAddTeacher = () => {
    addTeacherForm.resetFields()
    loadTeacherOptions()
    setAddTeacherModalOpen(true)
  }

  const handleAddTeacherSubmit = async () => {
    try {
      const values = await addTeacherForm.validateFields()
      setAddTeacherSubmitting(true)
      await apiPost(`/api/classes/${classId}`, {
        action: 'addTeacher',
        teacherId: values.teacherId,
        subject: values.subject,
      })
      message.success('教师已添加')
      setAddTeacherModalOpen(false)
      loadDetail()
    } catch {
    } finally {
      setAddTeacherSubmitting(false)
    }
  }

  const handleRemoveTeacher = async (teacherClassId: number) => {
    try {
      await apiPost(`/api/classes/${classId}`, {
        action: 'removeTeacher',
        teacherClassId,
      })
      message.success('已移除任教')
      loadDetail()
    } catch {}
  }

  if (loading) {
    return (
      <div className="p-6 flex justify-center items-center min-h-[300px]">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
      </div>
    )
  }

  if (error || !detail) {
    return (
      <div className="p-6">
        <div className="text-red-500 text-sm bg-red-50 p-3 rounded">{error ?? '班级不存在'}</div>
        <Link href="/dashboard/classes" className="text-sm text-blue-600 hover:underline mt-4 inline-block">
          ← 返回班级列表
        </Link>
      </div>
    )
  }

  const studentColumns: ColumnsType<StudentItem> = [
    {
      title: '姓名',
      dataIndex: 'name',
      render: (name: string, s: StudentItem) => (
        <span className={s.disabled ? 'text-gray-400 line-through' : 'font-medium'}>{name}</span>
      ),
    },
    {
      title: '学号',
      dataIndex: 'studentNumber',
      width: 100,
      render: (v: string | null) => v || '-',
    },
    {
      title: '学籍状态',
      dataIndex: 'enrollmentStatus',
      width: 80,
      render: (v: string) => <Tag color={ENROLL_STATUS_COLOR[v] ?? 'default'}>{ENROLL_STATUS_LABEL[v] ?? v}</Tag>,
    },
    {
      title: '操作',
      width: 300,
      render: (_: unknown, s: StudentItem) => (
        <Space size={0}>
          <Button
            size="small"
            type="link"
            icon={<SwapOutlined />}
            onClick={() => handleTransfer(s.id)}
            loading={submitting === s.id}
          >
            转班
          </Button>
          {s.enrollmentStatus === 'STUDYING' && (
            <Popconfirm
              title="确定将该学生设为休学？"
              onConfirm={() => handleUpdateStatus(s.id, 'SUSPENDED')}
            >
              <Button size="small" type="link" icon={<StopOutlined />}>休学</Button>
            </Popconfirm>
          )}
          {s.enrollmentStatus === 'SUSPENDED' && (
            <>
              <Popconfirm
                title="确定将该学生恢复在读？"
                onConfirm={() => handleUpdateStatus(s.id, 'STUDYING')}
              >
                <Button size="small" type="link" icon={<CheckCircleOutlined />}>复学</Button>
              </Popconfirm>
              <Popconfirm
                title="确定将该学生设为退学？"
                onConfirm={() => handleUpdateStatus(s.id, 'WITHDRAWN')}
              >
                <Button size="small" type="link" danger>退学</Button>
              </Popconfirm>
            </>
          )}
          {s.enrollmentStatus === 'WITHDRAWN' && (
            <Popconfirm
              title="确定将该学生恢复在读？"
              onConfirm={() => handleUpdateStatus(s.id, 'STUDYING')}
            >
              <Button size="small" type="link" icon={<CheckCircleOutlined />}>复学</Button>
            </Popconfirm>
          )}
          <Popconfirm
            title="确认将该学生移出本班？"
            description="移出后学生将不属任何班级"
            okText="确认移出"
            cancelText="取消"
            onConfirm={() => handleRemoveStudent(s.id, false)}
          >
            <Button size="small" type="link" danger icon={<DeleteOutlined />}>移出</Button>
          </Popconfirm>
          <Popconfirm
            title="确认删除该学生？"
            description="此操作不可恢复"
            okText="删除"
            okType="danger"
            cancelText="取消"
            onConfirm={() => handleRemoveStudent(s.id, true)}
          >
            <Button size="small" type="link" danger>删除</Button>
          </Popconfirm>
        </Space>
      ),
    },
  ]

  const teacherColumns: ColumnsType<TeacherClassItem & { id: number }> = [
    {
      title: '教师姓名',
      dataIndex: 'teacherName',
    },
    {
      title: '任教学科',
      dataIndex: 'subject',
      render: (v: string) => <Tag color="blue">{SUBJECT_LABEL[v] ?? v}</Tag>,
    },
    {
      title: '操作',
      width: 120,
      render: (_: unknown, t: TeacherClassItem & { id: number }) => (
        <Popconfirm
          title="确定移除此教师？"
          onConfirm={() => handleRemoveTeacher(t.id)}
        >
          <Button size="small" type="link" danger icon={<DeleteOutlined />}>移除任教</Button>
        </Popconfirm>
      ),
    },
  ]

  const tabItems = [
    {
      key: 'students',
      label: `学生 (${detail.students.length})`,
      children: (
        <Table
          rowKey="id"
          columns={studentColumns}
          dataSource={detail.students}
          pagination={false}
          locale={{ emptyText: '暂无学生' }}
        />
      ),
    },
    {
      key: 'teachers',
      label: `任教教师 (${detail.teachers.length})`,
      children: (
        <div>
          <div className="mb-3">
            <Button type="primary" icon={<PlusOutlined />} onClick={handleAddTeacher}>添加任教教师</Button>
          </div>
          <Table
            rowKey="teacherId"
            columns={teacherColumns}
            dataSource={detail.teachers.map((t, i) => ({ ...t, id: i }))}
            pagination={false}
            locale={{ emptyText: '暂无教师' }}
          />
        </div>
      ),
    },
  ]

  return (
    <div className="p-6">
      <div className="mb-4">
        <Link href="/dashboard/classes" className="text-sm text-gray-400 hover:text-blue-600">
          <ArrowLeftOutlined className="mr-1" />返回班级列表
        </Link>
      </div>

      <div className="bg-white rounded-xl shadow p-5 mb-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold text-gray-800">{detail.name}</h1>
            <p className="text-sm text-gray-400 mt-1">
              班主任：{detail.headTeacherName ? <Tag color="purple" className="ml-1">{detail.headTeacherName}</Tag> : '未设置'}
              <span className="mx-3">|</span>
              在读学生：<span className="text-blue-600">{detail.students.length}</span>
            </p>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-xl shadow">
        <Tabs
          defaultActiveKey="students"
          items={tabItems}
          className="px-5 pt-3"
        />
      </div>

      <Modal
        title="学生转班"
        open={transferModalOpen}
        onOk={handleTransferSubmit}
        onCancel={() => setTransferModalOpen(false)}
        confirmLoading={transferSubmitting}
        okText="确认转班"
        cancelText="取消"
      >
        <Form form={transferForm} layout="vertical" className="mt-4">
          <Form.Item name="targetClassName" label="目标班级" rules={[{ required: true, message: '请选择目标班级' }]}>
            <Select
              placeholder="选择目标班级"
              options={classOptions
                .filter((c) => c.name !== detail.name)
                .map((c) => ({ label: c.name, value: c.name }))}
            />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title="添加任教教师"
        open={addTeacherModalOpen}
        onOk={handleAddTeacherSubmit}
        onCancel={() => setAddTeacherModalOpen(false)}
        confirmLoading={addTeacherSubmitting}
        okText="添加"
        cancelText="取消"
      >
        <Form form={addTeacherForm} layout="vertical" className="mt-4">
          <Form.Item name="teacherId" label="教师" rules={[{ required: true, message: '请选择教师' }]}>
            <Select
              placeholder="选择教师"
              showSearch
              filterOption={(input, option) =>
                (option?.label as string)?.includes(input)
              }
              options={teacherOptions.map((t) => ({ label: t.name, value: t.id }))}
            />
          </Form.Item>
          <Form.Item name="subject" label="任教学科" rules={[{ required: true, message: '请选择学科' }]}>
            <Select placeholder="选择学科" options={SUBJECT_OPTIONS} />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  )
}
