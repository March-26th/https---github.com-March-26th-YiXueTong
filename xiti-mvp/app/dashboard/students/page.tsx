'use client'

import { useEffect, useState, useCallback, useRef } from 'react'
import { Table, Button, Popconfirm, message, Input, Space, Modal, Form, Tag, Select, Upload } from 'antd'
import { PlusOutlined, SearchOutlined, EditOutlined, DeleteOutlined, StopOutlined, CheckCircleOutlined, UploadOutlined } from '@ant-design/icons'
import type { ColumnsType } from 'antd/es/table'
import { apiGet, apiPost, apiPut, apiDelete } from '@/lib/api/client'

interface UserProfile {
  id: string
  role: string
  name: string
  phone: string | null
  studentNumber: string | null
  className: string | null
  disabled: boolean
  createdAt: string
}

export default function StudentsPage() {
  const [students, setStudents] = useState<UserProfile[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(false)
  const [page, setPage] = useState(1)
  const [searchName, setSearchName] = useState('')
  const [filterClassName, setFilterClassName] = useState<string | undefined>(undefined)
  const [classNames, setClassNames] = useState<string[]>([])
  const [modalOpen, setModalOpen] = useState(false)
  const [editingStudent, setEditingStudent] = useState<UserProfile | null>(null)
  const [form] = Form.useForm()
  const [submitting, setSubmitting] = useState(false)
  const [importModalOpen, setImportModalOpen] = useState(false)
  const [importing, setImporting] = useState(false)
  const fileRef = useRef<File | null>(null)

  const loadStudents = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams({ role: 'STUDENT', page: String(page), pageSize: '20' })
      if (searchName) params.set('name', searchName)
      if (filterClassName) params.set('className', filterClassName)
      const json = await apiGet<UserProfile[]>(`/api/users?${params}`)
      setStudents(json.data)
      setTotal(json.pagination?.total ?? 0)
    } catch {
    } finally {
      setLoading(false)
    }
  }, [page, searchName, filterClassName])

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      setLoading(true)
      try {
        const params = new URLSearchParams({ role: 'STUDENT', page: String(page), pageSize: '20' })
        if (searchName) params.set('name', searchName)
        if (filterClassName) params.set('className', filterClassName)
        const json = await apiGet<UserProfile[]>(`/api/users?${params}`)
        if (!cancelled) {
          setStudents(json.data)
          setTotal(json.pagination?.total ?? 0)
        }
      } catch {
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => { cancelled = true }
  }, [page, searchName, filterClassName])

  useEffect(() => {
    fetch('/api/users/class-names')
      .then((r) => r.json())
      .then((json) => { if (json.success) setClassNames(json.data) })
      .catch(() => {})
  }, [])

  const handleAdd = () => {
    setEditingStudent(null)
    form.resetFields()
    setModalOpen(true)
  }

  const handleEdit = (student: UserProfile) => {
    setEditingStudent(student)
    form.setFieldsValue({
      name: student.name,
      studentNumber: student.studentNumber,
      className: student.className,
      phone: student.phone,
    })
    setModalOpen(true)
  }

  const handleSubmit = async () => {
    try {
      const values = await form.validateFields()
      setSubmitting(true)

      if (editingStudent) {
        await apiPut(`/api/users/${editingStudent.id}`, values)
        message.success('学生信息已更新')
      } else {
        await apiPost('/api/users', { ...values, role: 'STUDENT' })
        message.success('学生已添加')
      }

      setModalOpen(false)
      form.resetFields()
      loadStudents()
    } catch {
    } finally {
      setSubmitting(false)
    }
  }

  const handleToggleDisabled = async (student: UserProfile) => {
    try {
      await apiPut(`/api/users/${student.id}`, { disabled: !student.disabled })
      message.success(student.disabled ? '已启用' : '已禁用')
      loadStudents()
    } catch {}
  }

  const handleDelete = async (id: string) => {
    try {
      await apiDelete(`/api/users/${id}`)
      message.success('已删除')
      loadStudents()
    } catch {}
  }

  const handleImport = async () => {
    if (!fileRef.current) {
      message.warning('请选择 CSV 文件')
      return
    }
    setImporting(true)
    try {
      const formData = new FormData()
      formData.append('file', fileRef.current)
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
      loadStudents()
    } catch {
      message.error('导入失败')
    } finally {
      setImporting(false)
    }
  }

  const handleSearch = () => {
    setPage(1)
    loadStudents()
  }

  const columns: ColumnsType<UserProfile> = [
    {
      title: '姓名',
      dataIndex: 'name',
      render: (name: string, s: UserProfile) => (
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
      title: '班级',
      dataIndex: 'className',
      width: 100,
      render: (v: string | null) => v || '-',
    },
    {
      title: '电话',
      dataIndex: 'phone',
      width: 120,
      render: (v: string | null) => v || '-',
    },
    {
      title: '状态',
      width: 80,
      render: (_: unknown, s: UserProfile) =>
        s.disabled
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
      render: (_: unknown, s: UserProfile) => (
        <Space size={0}>
          <Button size="small" type="link" icon={<EditOutlined />} onClick={() => handleEdit(s)}>编辑</Button>
          <Popconfirm
            title={s.disabled ? '启用此学生？' : '禁用此学生？'}
            onConfirm={() => handleToggleDisabled(s)}
          >
            <Button size="small" type="link" icon={s.disabled ? <CheckCircleOutlined /> : <StopOutlined />}>
              {s.disabled ? '启用' : '禁用'}
            </Button>
          </Popconfirm>
          <Popconfirm
            title="确定删除此学生？"
            description="此操作不可恢复"
            okText="删除"
            okType="danger"
            cancelText="取消"
            onConfirm={() => handleDelete(s.id)}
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
        <h1 className="text-xl font-bold text-gray-800">学生管理</h1>
        <Space>
          <Button icon={<UploadOutlined />} onClick={() => setImportModalOpen(true)}>批量导入</Button>
          <Button type="primary" icon={<PlusOutlined />} onClick={handleAdd}>添加学生</Button>
        </Space>
      </div>

      <div className="flex items-center gap-3 mb-4 flex-wrap">
        <Input
          placeholder="搜索学生姓名"
          prefix={<SearchOutlined />}
          allowClear
          style={{ width: 180 }}
          value={searchName}
          onChange={(e) => setSearchName(e.target.value)}
          onPressEnter={handleSearch}
        />
        <Select
          allowClear
          placeholder="选择班级"
          style={{ width: 140 }}
          value={filterClassName}
          onChange={(v) => { setFilterClassName(v); setPage(1) }}
          options={classNames.map((c) => ({ label: c, value: c }))}
        />
        <Button type="primary" icon={<SearchOutlined />} onClick={handleSearch}>搜索</Button>
      </div>

      <Table
        rowKey="id"
        columns={columns}
        dataSource={students}
        loading={loading}
        pagination={{
          current: page,
          total,
          pageSize: 20,
          onChange: (p) => setPage(p),
          showTotal: (t) => `共 ${t} 名学生`,
        }}
        locale={{ emptyText: '暂无学生' }}
      />

      <Modal
        title={editingStudent ? '编辑学生' : '添加学生'}
        open={modalOpen}
        onOk={handleSubmit}
        onCancel={() => { setModalOpen(false); form.resetFields() }}
        confirmLoading={submitting}
        okText={editingStudent ? '保存' : '添加'}
        cancelText="取消"
      >
        <Form form={form} layout="vertical" className="mt-4">
          <Form.Item name="name" label="姓名" rules={[{ required: true, message: '请输入姓名' }]}>
            <Input placeholder="请输入学生姓名" />
          </Form.Item>
          <Form.Item name="studentNumber" label="学号" rules={editingStudent ? [] : [{ required: true, message: '请输入学号' }]}>
            <Input placeholder="请输入学号" disabled={!!editingStudent} />
          </Form.Item>
          <Form.Item name="className" label="班级">
            <Input placeholder="请输入班级，如：高一(1)班" />
          </Form.Item>
          <Form.Item name="phone" label="电话">
            <Input placeholder="请输入联系电话" />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title="批量导入学生"
        open={importModalOpen}
        onOk={handleImport}
        onCancel={() => { setImportModalOpen(false); fileRef.current = null }}
        confirmLoading={importing}
        okText="开始导入"
        cancelText="取消"
      >
        <div className="mt-4 space-y-4">
          <div className="text-sm text-gray-600">
            <p className="font-medium mb-2">CSV 文件格式要求：</p>
            <p>表头必须包含 <code className="bg-gray-100 px-1 rounded">姓名</code> 和 <code className="bg-gray-100 px-1 rounded">学号</code> 列，可选列：<code className="bg-gray-100 px-1 rounded">班级</code>、<code className="bg-gray-100 px-1 rounded">电话</code></p>
            <p className="mt-1 text-gray-400">示例：姓名,学号,班级,电话</p>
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
