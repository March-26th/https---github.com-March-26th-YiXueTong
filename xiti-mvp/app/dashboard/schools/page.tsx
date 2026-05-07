'use client'

import { useEffect, useState, useCallback } from 'react'
import { Table, Button, Popconfirm, message, Input, Space, Modal, Form, Select } from 'antd'
import { PlusOutlined, SearchOutlined, EditOutlined, DeleteOutlined } from '@ant-design/icons'
import type { ColumnsType } from 'antd/es/table'
import { apiGet, apiPost, apiPut, apiDelete } from '@/lib/api/client'

interface School {
  id: number
  name: string
  address: string | null
  createdAt: string
  updatedAt: string
}

export default function SchoolsPage() {
  const [schools, setSchools] = useState<School[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(false)
  const [page, setPage] = useState(1)
  const [searchName, setSearchName] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [editingSchool, setEditingSchool] = useState<School | null>(null)
  const [form] = Form.useForm()
  const [submitting, setSubmitting] = useState(false)

  const [deleteModalOpen, setDeleteModalOpen] = useState(false)
  const [deletingSchool, setDeletingSchool] = useState<School | null>(null)
  const [migrateSchoolId, setMigrateSchoolId] = useState<number | undefined>(undefined)
  const [deleting, setDeleting] = useState(false)

  const loadSchools = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams({ page: String(page), pageSize: '20' })
      if (searchName) params.set('name', searchName)
      const json = await apiGet<School[]>(`/api/schools?${params}`)
      setSchools(json.data)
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
        const params = new URLSearchParams({ page: String(page), pageSize: '20' })
        if (searchName) params.set('name', searchName)
        const json = await apiGet<School[]>(`/api/schools?${params}`)
        if (!cancelled) {
          setSchools(json.data)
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
    setEditingSchool(null)
    form.resetFields()
    setModalOpen(true)
  }

  const handleEdit = (school: School) => {
    setEditingSchool(school)
    form.setFieldsValue({
      name: school.name,
      address: school.address,
    })
    setModalOpen(true)
  }

  const handleSubmit = async () => {
    try {
      const values = await form.validateFields()
      setSubmitting(true)

      if (editingSchool) {
        await apiPut(`/api/schools/${editingSchool.id}`, values)
        message.success('学校信息已更新')
      } else {
        await apiPost('/api/schools', values)
        message.success('学校已添加')
      }

      setModalOpen(false)
      form.resetFields()
      loadSchools()
    } catch {
    } finally {
      setSubmitting(false)
    }
  }

  const handleDeleteClick = (school: School) => {
    setDeletingSchool(school)
    setMigrateSchoolId(undefined)
    setDeleteModalOpen(true)
  }

  const handleDeleteConfirm = async () => {
    if (!deletingSchool) return
    setDeleting(true)
    try {
      await apiDelete(`/api/schools/${deletingSchool.id}`, {
        migrateToSchoolId: migrateSchoolId ?? undefined,
      })
      message.success(migrateSchoolId ? '学校已删除，数据已迁移' : '学校已删除')
      setDeleteModalOpen(false)
      setDeletingSchool(null)
      setMigrateSchoolId(undefined)
      loadSchools()
    } catch {
    } finally {
      setDeleting(false)
    }
  }

  const handleSearch = () => {
    setPage(1)
    loadSchools()
  }

  const otherSchools = deletingSchool
    ? schools.filter((s) => s.id !== deletingSchool.id)
    : []

  const columns: ColumnsType<School> = [
    {
      title: 'ID',
      dataIndex: 'id',
      width: 60,
    },
    {
      title: '学校名称',
      dataIndex: 'name',
      render: (name: string) => <span className="font-medium">{name}</span>,
    },
    {
      title: '地址',
      dataIndex: 'address',
      render: (address: string | null) => address || '-',
    },
    {
      title: '创建时间',
      dataIndex: 'createdAt',
      width: 110,
      render: (v: string) => new Date(v).toLocaleDateString('zh-CN'),
    },
    {
      title: '操作',
      width: 160,
      render: (_: unknown, s: School) => (
        <Space size={0}>
          <Button size="small" type="link" icon={<EditOutlined />} onClick={() => handleEdit(s)}>编辑</Button>
          <Popconfirm
            title="确定删除此学校？"
            description="删除前需确认数据迁移方案"
            onConfirm={() => handleDeleteClick(s)}
            okText="继续"
            cancelText="取消"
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
        <h1 className="text-xl font-bold text-gray-800">学校管理</h1>
        <Button type="primary" icon={<PlusOutlined />} onClick={handleAdd}>添加学校</Button>
      </div>

      <div className="flex items-center gap-3 mb-4">
        <Input
          placeholder="搜索学校名称"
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
        dataSource={schools}
        loading={loading}
        pagination={{
          current: page,
          total,
          pageSize: 20,
          onChange: (p) => setPage(p),
          showTotal: (t) => `共 ${t} 所学校`,
        }}
        locale={{ emptyText: '暂无学校' }}
      />

      <Modal
        title={editingSchool ? '编辑学校' : '添加学校'}
        open={modalOpen}
        onOk={handleSubmit}
        onCancel={() => { setModalOpen(false); form.resetFields() }}
        confirmLoading={submitting}
        okText={editingSchool ? '保存' : '添加'}
        cancelText="取消"
      >
        <Form form={form} layout="vertical" className="mt-4">
          <Form.Item name="name" label="学校名称" rules={[{ required: true, message: '请输入学校名称' }]}>
            <Input placeholder="请输入学校名称" />
          </Form.Item>
          <Form.Item name="address" label="地址">
            <Input placeholder="请输入学校地址" />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title="删除学校"
        open={deleteModalOpen}
        onOk={handleDeleteConfirm}
        onCancel={() => { setDeleteModalOpen(false); setDeletingSchool(null); setMigrateSchoolId(undefined) }}
        confirmLoading={deleting}
        okText="确认删除"
        okType="danger"
        cancelText="取消"
      >
        {deletingSchool && (
          <div className="mt-4 space-y-4">
            <div className="bg-red-50 p-4 rounded-lg">
              <p className="text-red-700 font-medium">确定要删除「{deletingSchool.name}」吗？</p>
              <p className="text-red-600 text-sm mt-1">此操作不可恢复，请确认数据迁移方案</p>
            </div>
            <div>
              <p className="text-sm text-gray-600 mb-2">数据迁移目标学校（可选）：</p>
              <p className="text-xs text-gray-400 mb-2">如不选择迁移目标，该校关联数据将被级联删除</p>
              <Select
                allowClear
                placeholder="选择迁移目标学校"
                style={{ width: '100%' }}
                value={migrateSchoolId}
                onChange={setMigrateSchoolId}
                options={otherSchools.map((s) => ({ label: s.name, value: s.id }))}
              />
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
