'use client'

import { useEffect, useState, useCallback } from 'react'
import { Table, Button, Popconfirm, message, Input, Space, Modal, Form, Select, Tag } from 'antd'
import { PlusOutlined, SearchOutlined, EditOutlined, DeleteOutlined } from '@ant-design/icons'
import type { ColumnsType } from 'antd/es/table'
import { apiGet, apiPost, apiPut, apiDelete } from '@/lib/api/client'

interface School {
  id: number
  name: string
}

interface AppConfig {
  id: number
  schoolId: number
  key: string
  value: unknown
  updatedAt: string
}

export default function SystemPage() {
  const [configs, setConfigs] = useState<AppConfig[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(false)
  const [page, setPage] = useState(1)
  const [searchKey, setSearchKey] = useState('')
  const [schools, setSchools] = useState<School[]>([])

  const [modalOpen, setModalOpen] = useState(false)
  const [editingConfig, setEditingConfig] = useState<AppConfig | null>(null)
  const [form] = Form.useForm()
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    apiGet<School[]>('/api/schools?pageSize=100')
      .then((json) => setSchools(json.data ?? []))
      .catch(() => {})
  }, [])

  const loadConfigs = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams({ page: String(page), pageSize: '20' })
      if (searchKey) params.set('key', searchKey)
      const json = await apiGet<AppConfig[]>(`/api/app-config?${params}`)
      setConfigs(json.data)
      setTotal(json.pagination?.total ?? 0)
    } catch {
    } finally {
      setLoading(false)
    }
  }, [page, searchKey])

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      setLoading(true)
      try {
        const params = new URLSearchParams({ page: String(page), pageSize: '20' })
        if (searchKey) params.set('key', searchKey)
        const json = await apiGet<AppConfig[]>(`/api/app-config?${params}`)
        if (!cancelled) {
          setConfigs(json.data)
          setTotal(json.pagination?.total ?? 0)
        }
      } catch {
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => { cancelled = true }
  }, [page, searchKey])

  const handleAdd = () => {
    setEditingConfig(null)
    form.resetFields()
    setModalOpen(true)
  }

  const handleEdit = (config: AppConfig) => {
    setEditingConfig(config)
    form.setFieldsValue({
      key: config.key,
      value: typeof config.value === 'string' ? config.value : JSON.stringify(config.value, null, 2),
      schoolId: config.schoolId,
    })
    setModalOpen(true)
  }

  const handleSubmit = async () => {
    try {
      const values = await form.validateFields()
      setSubmitting(true)

      let parsedValue: unknown = values.value
      try {
        parsedValue = JSON.parse(values.value)
      } catch {
        parsedValue = values.value
      }

      if (editingConfig) {
        await apiPut(`/api/app-config/${editingConfig.id}`, {
          key: values.key,
          value: parsedValue,
          schoolId: values.schoolId,
        })
        message.success('配置项已更新')
      } else {
        await apiPost('/api/app-config', {
          key: values.key,
          value: parsedValue,
          schoolId: values.schoolId,
        })
        message.success('配置项已添加')
      }

      setModalOpen(false)
      form.resetFields()
      loadConfigs()
    } catch {
    } finally {
      setSubmitting(false)
    }
  }

  const handleDelete = async (id: number) => {
    try {
      await apiDelete(`/api/app-config/${id}`)
      message.success('配置项已删除')
      loadConfigs()
    } catch {}
  }

  const handleSearch = () => {
    setPage(1)
    loadConfigs()
  }

  const getSchoolName = (schoolId: number) => {
    const school = schools.find((s) => s.id === schoolId)
    return school ? school.name : `学校#${schoolId}`
  }

  const columns: ColumnsType<AppConfig> = [
    {
      title: '配置键',
      dataIndex: 'key',
      render: (key: string) => <span className="font-mono text-sm font-medium">{key}</span>,
    },
    {
      title: '配置值',
      dataIndex: 'value',
      render: (value: unknown) => (
        <span className="font-mono text-sm text-gray-500">
          {typeof value === 'string' ? value : JSON.stringify(value)}
        </span>
      ),
    },
    {
      title: '学校',
      dataIndex: 'schoolId',
      width: 120,
      render: (schoolId: number) => (
        <Tag color="blue">{getSchoolName(schoolId)}</Tag>
      ),
    },
    {
      title: '更新时间',
      dataIndex: 'updatedAt',
      width: 110,
      render: (v: string) => new Date(v).toLocaleDateString('zh-CN'),
    },
    {
      title: '操作',
      width: 160,
      render: (_: unknown, c: AppConfig) => (
        <Space size={0}>
          <Button size="small" type="link" icon={<EditOutlined />} onClick={() => handleEdit(c)}>编辑</Button>
          <Popconfirm
            title="确定删除此配置项？"
            description="此操作不可恢复"
            okText="删除"
            okType="danger"
            cancelText="取消"
            onConfirm={() => handleDelete(c.id)}
          >
            <Button size="small" type="link" danger icon={<DeleteOutlined />}>删除</Button>
          </Popconfirm>
        </Space>
      ),
    },
  ]

  return (
    <div className="p-6">
      <h1 className="text-xl font-bold text-gray-800 mb-6">系统设置</h1>

      <div className="bg-white rounded-xl shadow p-6 mb-6">
        <h2 className="text-lg font-semibold text-gray-700 mb-4">系统信息</h2>
        <div className="grid grid-cols-2 gap-4 text-sm">
          <div>
            <span className="text-gray-500">版本：</span>
            <span className="font-medium">V2</span>
          </div>
          <div>
            <span className="text-gray-500">学校数：</span>
            <span className="font-medium">{schools.length}</span>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-xl shadow overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b">
          <h2 className="text-lg font-semibold text-gray-700">应用配置</h2>
          <Button type="primary" icon={<PlusOutlined />} onClick={handleAdd}>新增配置</Button>
        </div>

        <div className="px-6 py-3 border-b bg-gray-50">
          <div className="flex items-center gap-3">
            <Input
              placeholder="搜索配置键"
              prefix={<SearchOutlined />}
              allowClear
              style={{ width: 200 }}
              value={searchKey}
              onChange={(e) => setSearchKey(e.target.value)}
              onPressEnter={handleSearch}
            />
            <Button type="primary" icon={<SearchOutlined />} onClick={handleSearch}>搜索</Button>
          </div>
        </div>

        <Table
          rowKey="id"
          columns={columns}
          dataSource={configs}
          loading={loading}
          pagination={{
            current: page,
            total,
            pageSize: 20,
            onChange: (p) => setPage(p),
            showTotal: (t) => `共 ${t} 项配置`,
          }}
          locale={{ emptyText: '暂无配置项' }}
        />
      </div>

      <Modal
        title={editingConfig ? '编辑配置项' : '新增配置项'}
        open={modalOpen}
        onOk={handleSubmit}
        onCancel={() => { setModalOpen(false); form.resetFields() }}
        confirmLoading={submitting}
        okText={editingConfig ? '保存' : '添加'}
        cancelText="取消"
        width={560}
      >
        <Form form={form} layout="vertical" className="mt-4">
          <Form.Item name="key" label="配置键" rules={[{ required: true, message: '请输入配置键' }]}>
            <Input placeholder="如：omr_config_v1" disabled={!!editingConfig} />
          </Form.Item>
          <Form.Item name="value" label="配置值" rules={[{ required: true, message: '请输入配置值' }]}>
            <Input.TextArea rows={6} placeholder="输入 JSON 或字符串值" />
          </Form.Item>
          <Form.Item name="schoolId" label="所属学校" rules={[{ required: true, message: '请选择学校' }]}>
            <Select placeholder="请选择学校" options={schools.map((s) => ({ label: s.name, value: s.id }))} />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  )
}
