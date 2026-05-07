'use client'

import { useEffect, useState, useCallback, useRef } from 'react'
import { Table, Button, Popconfirm, message, Input, Space, Modal, Form, Tag, Select, Upload } from 'antd'
import { PlusOutlined, SearchOutlined, EditOutlined, DeleteOutlined, StopOutlined, CheckCircleOutlined, UploadOutlined } from '@ant-design/icons'
import type { ColumnsType } from 'antd/es/table'
import { apiGet, apiPost, apiPut, apiDelete } from '@/lib/api/client'

interface School {
  id: number
  name: string
}

interface UserProfile {
  id: string
  authUserId: string
  role: string
  name: string
  schoolId: number
  phone: string | null
  studentNumber: string | null
  className: string | null
  disabled: boolean
  createdAt: string
}

const ROLE_LABELS: Record<string, string> = {
  TEACHER: '教师',
  STUDENT: '学生',
  SCHOOL_ADMIN: '学校管理员',
  SUPER_ADMIN: '超级管理员',
}

const ROLE_OPTIONS = [
  { label: '教师', value: 'TEACHER' },
  { label: '学生', value: 'STUDENT' },
  { label: '学校管理员', value: 'SCHOOL_ADMIN' },
  { label: '超级管理员', value: 'SUPER_ADMIN' },
]

export default function UsersPage() {
  const [users, setUsers] = useState<UserProfile[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(false)
  const [page, setPage] = useState(1)
  const [searchName, setSearchName] = useState('')
  const [filterRole, setFilterRole] = useState<string | undefined>(undefined)
  const [filterSchoolId, setFilterSchoolId] = useState<number | undefined>(undefined)
  const [schools, setSchools] = useState<School[]>([])

  const [modalOpen, setModalOpen] = useState(false)
  const [editingUser, setEditingUser] = useState<UserProfile | null>(null)
  const [form] = Form.useForm()
  const [submitting, setSubmitting] = useState(false)

  const [importModalOpen, setImportModalOpen] = useState(false)
  const [importing, setImporting] = useState(false)
  const [importSchoolId, setImportSchoolId] = useState<number | undefined>(undefined)
  const [importRole, setImportRole] = useState<string>('STUDENT')
  const fileRef = useRef<File | null>(null)

  useEffect(() => {
    apiGet<School[]>('/api/schools?pageSize=100')
      .then((json) => setSchools(json.data ?? []))
      .catch(() => {})
  }, [])

  const loadUsers = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams({ page: String(page), pageSize: '20' })
      if (searchName) params.set('name', searchName)
      if (filterRole) params.set('role', filterRole)
      if (filterSchoolId) params.set('schoolId', String(filterSchoolId))
      const json = await apiGet<UserProfile[]>(`/api/users?${params}`)
      setUsers(json.data)
      setTotal(json.pagination?.total ?? 0)
    } catch {
    } finally {
      setLoading(false)
    }
  }, [page, searchName, filterRole, filterSchoolId])

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      setLoading(true)
      try {
        const params = new URLSearchParams({ page: String(page), pageSize: '20' })
        if (searchName) params.set('name', searchName)
        if (filterRole) params.set('role', filterRole)
        if (filterSchoolId) params.set('schoolId', String(filterSchoolId))
        const json = await apiGet<UserProfile[]>(`/api/users?${params}`)
        if (!cancelled) {
          setUsers(json.data)
          setTotal(json.pagination?.total ?? 0)
        }
      } catch {
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => { cancelled = true }
  }, [page, searchName, filterRole, filterSchoolId])

  const handleAdd = () => {
    setEditingUser(null)
    form.resetFields()
    setModalOpen(true)
  }

  const handleEdit = (user: UserProfile) => {
    setEditingUser(user)
    form.setFieldsValue({
      name: user.name,
      phone: user.phone,
      studentNumber: user.studentNumber,
      className: user.className,
    })
    setModalOpen(true)
  }

  const handleSubmit = async () => {
    try {
      const values = await form.validateFields()
      setSubmitting(true)

      if (editingUser) {
        await apiPut(`/api/users/${editingUser.id}`, values)
        message.success('用户信息已更新')
      } else {
        await apiPost('/api/users', values)
        message.success('用户已添加')
      }

      setModalOpen(false)
      form.resetFields()
      loadUsers()
    } catch {
    } finally {
      setSubmitting(false)
    }
  }

  const handleToggleDisabled = async (user: UserProfile) => {
    try {
      await apiPut(`/api/users/${user.id}`, { disabled: !user.disabled })
      message.success(user.disabled ? '已启用' : '已禁用')
      loadUsers()
    } catch {}
  }

  const handleDelete = async (id: string) => {
    try {
      await apiDelete(`/api/users/${id}`)
      message.success('已删除')
      loadUsers()
    } catch {}
  }

  const handleImport = async () => {
    if (!fileRef.current) {
      message.warning('请选择 CSV 文件')
      return
    }
    if (!importSchoolId) {
      message.warning('请选择导入目标学校')
      return
    }
    setImporting(true)
    try {
      const formData = new FormData()
      formData.append('file', fileRef.current)
      formData.append('schoolId', String(importSchoolId))
      formData.append('role', importRole)
      const res = await fetch('/api/users/import', { method: 'POST', body: formData })
      const json = await res.json()
      if (!res.ok || json.success === false) {
        message.error(json.error ?? '导入失败')
        return
      }
      const result = json.data
      message.success(`导入完成：成功 ${result.created} 条，跳过 ${result.skipped} 条${result.errors.length > 0 ? `，失败 ${result.errors.length} 条` : ''}`)
      if (result.errors.length > 0) {
        console.error('导入错误:', result.errors)
      }
      setImportModalOpen(false)
      fileRef.current = null
      setImportSchoolId(undefined)
      setImportRole('STUDENT')
      loadUsers()
    } catch {
      message.error('导入失败')
    } finally {
      setImporting(false)
    }
  }

  const handleSearch = () => {
    setPage(1)
    loadUsers()
  }

  const getSchoolName = (schoolId: number) => {
    const school = schools.find((s) => s.id === schoolId)
    return school ? school.name : `学校#${schoolId}`
  }

  const columns: ColumnsType<UserProfile> = [
    {
      title: '姓名',
      dataIndex: 'name',
      render: (name: string, u: UserProfile) => (
        <span className={u.disabled ? 'text-gray-400 line-through' : 'font-medium'}>{name}</span>
      ),
    },
    {
      title: '角色',
      dataIndex: 'role',
      width: 100,
      align: 'center',
      render: (role: string) => (
        <span className={`text-xs px-2 py-0.5 rounded ${
          role === 'SUPER_ADMIN' ? 'bg-purple-50 text-purple-600' :
          role === 'SCHOOL_ADMIN' ? 'bg-orange-50 text-orange-600' :
          role === 'TEACHER' ? 'bg-blue-50 text-blue-600' :
          'bg-green-50 text-green-600'
        }`}>
          {ROLE_LABELS[role] || role}
        </span>
      ),
    },
    {
      title: '学校',
      dataIndex: 'schoolId',
      width: 120,
      render: (schoolId: number) => getSchoolName(schoolId),
    },
    {
      title: '学号',
      dataIndex: 'studentNumber',
      width: 90,
      render: (v: string | null) => v || '-',
    },
    {
      title: '班级',
      dataIndex: 'className',
      width: 100,
      render: (v: string | null) => v || '-',
    },
    {
      title: '状态',
      width: 70,
      render: (_: unknown, u: UserProfile) =>
        u.disabled
          ? <Tag color="red">已禁用</Tag>
          : <Tag color="green">正常</Tag>,
    },
    {
      title: '注册时间',
      dataIndex: 'createdAt',
      width: 100,
      render: (v: string) => new Date(v).toLocaleDateString('zh-CN'),
    },
    {
      title: '操作',
      width: 200,
      render: (_: unknown, u: UserProfile) => (
        <Space size={0}>
          <Button size="small" type="link" icon={<EditOutlined />} onClick={() => handleEdit(u)}>编辑</Button>
          <Popconfirm
            title={u.disabled ? '启用此用户？' : '禁用此用户？'}
            onConfirm={() => handleToggleDisabled(u)}
          >
            <Button size="small" type="link" icon={u.disabled ? <CheckCircleOutlined /> : <StopOutlined />}>
              {u.disabled ? '启用' : '禁用'}
            </Button>
          </Popconfirm>
          <Popconfirm
            title="确定删除此用户？"
            description="此操作不可恢复"
            okText="删除"
            okType="danger"
            cancelText="取消"
            onConfirm={() => handleDelete(u.id)}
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
        <h1 className="text-xl font-bold text-gray-800">用户管理</h1>
        <Space>
          <Button icon={<UploadOutlined />} onClick={() => setImportModalOpen(true)}>批量导入</Button>
          <Button type="primary" icon={<PlusOutlined />} onClick={handleAdd}>添加用户</Button>
        </Space>
      </div>

      <div className="flex items-center gap-3 mb-4 flex-wrap">
        <Input
          placeholder="搜索用户姓名"
          prefix={<SearchOutlined />}
          allowClear
          style={{ width: 180 }}
          value={searchName}
          onChange={(e) => setSearchName(e.target.value)}
          onPressEnter={handleSearch}
        />
        <Select
          allowClear
          placeholder="角色筛选"
          style={{ width: 120 }}
          value={filterRole}
          onChange={(v) => { setFilterRole(v); setPage(1) }}
          options={ROLE_OPTIONS}
        />
        <Select
          allowClear
          placeholder="学校筛选"
          style={{ width: 160 }}
          value={filterSchoolId}
          onChange={(v) => { setFilterSchoolId(v); setPage(1) }}
          options={schools.map((s) => ({ label: s.name, value: s.id }))}
        />
        <Button type="primary" icon={<SearchOutlined />} onClick={handleSearch}>搜索</Button>
      </div>

      <Table
        rowKey="id"
        columns={columns}
        dataSource={users}
        loading={loading}
        pagination={{
          current: page,
          total,
          pageSize: 20,
          onChange: (p) => setPage(p),
          showTotal: (t) => `共 ${t} 名用户`,
        }}
        locale={{ emptyText: '暂无用户' }}
      />

      <Modal
        title={editingUser ? '编辑用户' : '添加用户'}
        open={modalOpen}
        onOk={handleSubmit}
        onCancel={() => { setModalOpen(false); form.resetFields() }}
        confirmLoading={submitting}
        okText={editingUser ? '保存' : '添加'}
        cancelText="取消"
      >
        <Form form={form} layout="vertical" className="mt-4">
          {!editingUser && (
            <>
              <Form.Item name="role" label="角色" rules={[{ required: true, message: '请选择角色' }]}>
                <Select placeholder="请选择角色" options={ROLE_OPTIONS} />
              </Form.Item>
              <Form.Item name="schoolId" label="所属学校" rules={[{ required: true, message: '请选择学校' }]}>
                <Select placeholder="请选择学校" options={schools.map((s) => ({ label: s.name, value: s.id }))} />
              </Form.Item>
            </>
          )}
          <Form.Item name="name" label="姓名" rules={[{ required: true, message: '请输入姓名' }]}>
            <Input placeholder="请输入姓名" />
          </Form.Item>
          {!editingUser && (
            <Form.Item name="studentNumber" label="学号（学生必填）">
              <Input placeholder="学生角色请输入学号" />
            </Form.Item>
          )}
          {editingUser && (
            <Form.Item name="studentNumber" label="学号">
              <Input placeholder="学号" disabled />
            </Form.Item>
          )}
          <Form.Item name="className" label="班级">
            <Input placeholder="请输入班级" />
          </Form.Item>
          <Form.Item name="phone" label="电话">
            <Input placeholder="请输入联系电话" />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title="批量导入用户"
        open={importModalOpen}
        onOk={handleImport}
        onCancel={() => { setImportModalOpen(false); fileRef.current = null; setImportSchoolId(undefined); setImportRole('STUDENT') }}
        confirmLoading={importing}
        okText="开始导入"
        cancelText="取消"
      >
        <div className="mt-4 space-y-4">
          <div>
            <p className="text-sm font-medium text-gray-700 mb-2">导入目标学校</p>
            <Select
              placeholder="请选择学校"
              style={{ width: '100%' }}
              value={importSchoolId}
              onChange={setImportSchoolId}
              options={schools.map((s) => ({ label: s.name, value: s.id }))}
            />
          </div>
          <div>
            <p className="text-sm font-medium text-gray-700 mb-2">默认角色</p>
            <Select
              style={{ width: '100%' }}
              value={importRole}
              onChange={setImportRole}
              options={[
                { label: '学生', value: 'STUDENT' },
                { label: '教师', value: 'TEACHER' },
                { label: '学校管理员', value: 'SCHOOL_ADMIN' },
              ]}
            />
            <p className="text-xs text-gray-400 mt-1">CSV 中无「角色」列时使用此默认角色</p>
          </div>
          <div className="text-sm text-gray-600">
            <p className="font-medium mb-2">CSV 文件格式要求：</p>
            <p>表头必须包含 <code className="bg-gray-100 px-1 rounded">姓名</code> 列，可选列：<code className="bg-gray-100 px-1 rounded">学号</code>、<code className="bg-gray-100 px-1 rounded">班级</code>、<code className="bg-gray-100 px-1 rounded">电话</code>、<code className="bg-gray-100 px-1 rounded">角色</code></p>
            <p className="mt-1 text-gray-400">角色列支持：学生/教师/学校管理员（或 STUDENT/TEACHER/SCHOOL_ADMIN）</p>
            <p className="mt-1 text-gray-400">示例：姓名,学号,班级,电话,角色</p>
          </div>
          <Upload
            accept=".csv"
            maxCount={1}
            beforeUpload={(file) => { fileRef.current = file; return false }}
            onRemove={() => { fileRef.current = null }}
          >
            <Button icon={<UploadOutlined />}>选择 CSV 文件</Button>
          </Upload>
        </div>
      </Modal>
    </div>
  )
}
