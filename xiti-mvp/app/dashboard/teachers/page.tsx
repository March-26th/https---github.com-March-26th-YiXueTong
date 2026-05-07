'use client'

import { useEffect, useState, useCallback } from 'react'
import { Table, Button, Popconfirm, message, Input, Space, Modal, Form, Tag } from 'antd'
import { PlusOutlined, SearchOutlined, EditOutlined, DeleteOutlined, StopOutlined, CheckCircleOutlined } from '@ant-design/icons'
import type { ColumnsType } from 'antd/es/table'
import { apiGet, apiPost, apiPut, apiDelete } from '@/lib/api/client'

interface TeacherClass {
  className: string
  subject: string
}

interface UserProfile {
  id: string
  role: string
  name: string
  phone: string | null
  studentNumber: string | null
  className: string | null
  disabled: boolean
  createdAt: string
  teacherClasses?: TeacherClass[]
}

const SUBJECT_LABEL: Record<string, string> = {
  MATHEMATICS: '数学', PHYSICS: '物理', CHEMISTRY: '化学',
  BIOLOGY: '生物', HISTORY: '历史', GEOGRAPHY: '地理',
  POLITICS: '政治', CHINESE: '语文', ENGLISH: '英语',
}

export default function TeachersPage() {
  const [teachers, setTeachers] = useState<UserProfile[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(false)
  const [page, setPage] = useState(1)
  const [searchName, setSearchName] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [editingTeacher, setEditingTeacher] = useState<UserProfile | null>(null)
  const [form] = Form.useForm()
  const [submitting, setSubmitting] = useState(false)

  const loadTeachers = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams({ role: 'TEACHER', page: String(page), pageSize: '20' })
      if (searchName) params.set('name', searchName)
      const json = await apiGet<UserProfile[]>(`/api/users?${params}`)
      setTeachers(json.data)
      setTotal(json.pagination?.total ?? 0)
    } catch {
    } finally {
      setLoading(false)
    }
  }, [page, searchName])

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      setLoading(true)
      try {
        const params = new URLSearchParams({ role: 'TEACHER', page: String(page), pageSize: '20' })
        if (searchName) params.set('name', searchName)
        const json = await apiGet<UserProfile[]>(`/api/users?${params}`)
        if (!cancelled) {
          setTeachers(json.data)
          setTotal(json.pagination?.total ?? 0)
        }
      } catch {
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => { cancelled = true }
  }, [page, searchName])

  const handleAdd = () => {
    setEditingTeacher(null)
    form.resetFields()
    setModalOpen(true)
  }

  const handleEdit = (teacher: UserProfile) => {
    setEditingTeacher(teacher)
    form.setFieldsValue({
      name: teacher.name,
      phone: teacher.phone,
    })
    setModalOpen(true)
  }

  const handleSubmit = async () => {
    try {
      const values = await form.validateFields()
      setSubmitting(true)

      if (editingTeacher) {
        await apiPut(`/api/users/${editingTeacher.id}`, values)
        message.success('教师信息已更新')
      } else {
        await apiPost('/api/users', { ...values, role: 'TEACHER' })
        message.success('教师已添加')
      }

      setModalOpen(false)
      form.resetFields()
      loadTeachers()
    } catch {
    } finally {
      setSubmitting(false)
    }
  }

  const handleToggleDisabled = async (teacher: UserProfile) => {
    try {
      await apiPut(`/api/users/${teacher.id}`, { disabled: !teacher.disabled })
      message.success(teacher.disabled ? '已启用' : '已禁用')
      loadTeachers()
    } catch {}
  }

  const handleDelete = async (id: string) => {
    try {
      await apiDelete(`/api/users/${id}`)
      message.success('已删除')
      loadTeachers()
    } catch {}
  }

  const handleSearch = () => {
    setPage(1)
    loadTeachers()
  }

  const columns: ColumnsType<UserProfile> = [
    {
      title: '姓名',
      dataIndex: 'name',
      render: (name: string, t: UserProfile) => (
        <span className={t.disabled ? 'text-gray-400 line-through' : 'font-medium'}>{name}</span>
      ),
    },
    {
      title: '电话',
      dataIndex: 'phone',
      render: (phone: string | null) => phone || '-',
    },
    {
      title: '任教班级',
      render: (_: unknown, t: UserProfile) => {
        if (!t.teacherClasses || t.teacherClasses.length === 0) return '-'
        return (
          <div className="flex flex-wrap gap-1">
            {t.teacherClasses.map((tc, i) => (
              <Tag key={i} color="blue">{tc.className} {SUBJECT_LABEL[tc.subject] ?? tc.subject}</Tag>
            ))}
          </div>
        )
      },
    },
    {
      title: '状态',
      width: 80,
      render: (_: unknown, t: UserProfile) =>
        t.disabled
          ? <Tag color="red">已禁用</Tag>
          : <Tag color="green">正常</Tag>,
    },
    {
      title: '注册时间',
      dataIndex: 'createdAt',
      width: 110,
      render: (v: string) => new Date(v).toLocaleDateString('zh-CN'),
    },
    {
      title: '操作',
      width: 200,
      render: (_: unknown, t: UserProfile) => (
        <Space size={0}>
          <Button size="small" type="link" icon={<EditOutlined />} onClick={() => handleEdit(t)}>编辑</Button>
          <Popconfirm
            title={t.disabled ? '启用此教师？' : '禁用此教师？'}
            description={t.disabled ? '启用后教师可正常使用系统' : '禁用后教师将无法使用系统'}
            onConfirm={() => handleToggleDisabled(t)}
          >
            <Button size="small" type="link" icon={t.disabled ? <CheckCircleOutlined /> : <StopOutlined />}>
              {t.disabled ? '启用' : '禁用'}
            </Button>
          </Popconfirm>
          <Popconfirm
            title="确定删除此教师？"
            description="此操作不可恢复"
            okText="删除"
            okType="danger"
            cancelText="取消"
            onConfirm={() => handleDelete(t.id)}
          >
            <Button size="small" type="link" danger icon={<DeleteOutlined />}>删除</Button>
          </Popconfirm>
        </Space>
      ),
    },
  ]

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-xl font-bold text-gray-800">教师管理</h1>
        <Button type="primary" icon={<PlusOutlined />} onClick={handleAdd}>添加教师</Button>
      </div>

      <div className="flex items-center gap-3 mb-4">
        <Input
          placeholder="搜索教师姓名"
          prefix={<SearchOutlined />}
          allowClear
          style={{ width: 200 }}
          value={searchName}
          onChange={(e) => setSearchName(e.target.value)}
          onPressEnter={handleSearch}
        />
        <Button type="primary" icon={<SearchOutlined />} onClick={handleSearch}>搜索</Button>
      </div>

      <Table
        rowKey="id"
        columns={columns}
        dataSource={teachers}
        loading={loading}
        pagination={{
          current: page,
          total,
          pageSize: 20,
          onChange: (p) => setPage(p),
          showTotal: (t) => `共 ${t} 名教师`,
        }}
        locale={{ emptyText: '暂无教师' }}
      />

      <Modal
        title={editingTeacher ? '编辑教师' : '添加教师'}
        open={modalOpen}
        onOk={handleSubmit}
        onCancel={() => { setModalOpen(false); form.resetFields() }}
        confirmLoading={submitting}
        okText={editingTeacher ? '保存' : '添加'}
        cancelText="取消"
      >
        <Form form={form} layout="vertical" className="mt-4">
          <Form.Item name="name" label="姓名" rules={[{ required: true, message: '请输入姓名' }]}>
            <Input placeholder="请输入教师姓名" />
          </Form.Item>
          <Form.Item name="phone" label="电话">
            <Input placeholder="请输入联系电话" />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  )
}
