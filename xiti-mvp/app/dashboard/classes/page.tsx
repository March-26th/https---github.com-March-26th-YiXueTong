'use client'

import { useEffect, useState, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { Table, Button, Popconfirm, message, Input, Space, Modal, Form, Select, Tag } from 'antd'
import { PlusOutlined, EditOutlined, DeleteOutlined, EyeOutlined } from '@ant-design/icons'
import type { ColumnsType } from 'antd/es/table'
import { apiGet, apiPost, apiPut, apiDelete } from '@/lib/api/client'

interface ClassItem {
  id: number
  schoolId: number
  name: string
  headTeacherId: string | null
  headTeacherName: string | null
  studentCount: number
  teacherCount: number
}

interface TeacherOption {
  id: string
  name: string
}

export default function ClassesPage() {
  const router = useRouter()
  const [classes, setClasses] = useState<ClassItem[]>([])
  const [loading, setLoading] = useState(false)
  const [modalOpen, setModalOpen] = useState(false)
  const [editingClass, setEditingClass] = useState<ClassItem | null>(null)
  const [form] = Form.useForm()
  const [submitting, setSubmitting] = useState(false)
  const [teachers, setTeachers] = useState<TeacherOption[]>([])

  const loadClasses = useCallback(async () => {
    setLoading(true)
    try {
      const json = await apiGet<ClassItem[]>('/api/classes')
      setClasses(json.data)
    } catch {
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadClasses()
  }, [loadClasses])

  const loadTeachers = async () => {
    try {
      const json = await apiGet<TeacherOption[]>('/api/users?role=TEACHER&pageSize=200')
      setTeachers(json.data)
    } catch {}
  }

  const handleAdd = () => {
    setEditingClass(null)
    form.resetFields()
    setModalOpen(true)
  }

  const handleEdit = async (cls: ClassItem) => {
    setEditingClass(cls)
    form.setFieldsValue({
      name: cls.name,
      headTeacherId: cls.headTeacherId ?? undefined,
    })
    await loadTeachers()
    setModalOpen(true)
  }

  const handleSubmit = async () => {
    try {
      const values = await form.validateFields()
      setSubmitting(true)

      if (editingClass) {
        await apiPut(`/api/classes/${editingClass.id}`, values)
        message.success('班级信息已更新')
      } else {
        await apiPost('/api/classes', { name: values.name })
        message.success('班级已创建')
      }

      setModalOpen(false)
      form.resetFields()
      loadClasses()
    } catch {
    } finally {
      setSubmitting(false)
    }
  }

  const handleDelete = async (id: number) => {
    try {
      await apiDelete(`/api/classes/${id}`)
      message.success('已删除')
      loadClasses()
    } catch {}
  }

  const columns: ColumnsType<ClassItem> = [
    {
      title: '班级名称',
      dataIndex: 'name',
      render: (name: string) => <span className="font-medium">{name}</span>,
    },
    {
      title: '班主任',
      dataIndex: 'headTeacherName',
      width: 120,
      render: (v: string | null) => v ? <Tag color="purple">{v}</Tag> : <span className="text-gray-400">未设置</span>,
    },
    {
      title: '学生人数',
      dataIndex: 'studentCount',
      width: 100,
      render: (v: number) => <span className="text-blue-600">{v}</span>,
    },
    {
      title: '教师人数',
      dataIndex: 'teacherCount',
      width: 100,
      render: (v: number) => <span className="text-green-600">{v}</span>,
    },
    {
      title: '操作',
      width: 220,
      render: (_: unknown, cls: ClassItem) => (
        <Space size={0}>
          <Button
            size="small"
            type="link"
            icon={<EyeOutlined />}
            onClick={() => router.push(`/dashboard/classes/${cls.id}`)}
          >
            查看详情
          </Button>
          <Button
            size="small"
            type="link"
            icon={<EditOutlined />}
            onClick={() => handleEdit(cls)}
          >
            编辑
          </Button>
          <Popconfirm
            title="确定删除此班级？"
            description="删除后该班级学生将被移出班级"
            okText="删除"
            okType="danger"
            cancelText="取消"
            onConfirm={() => handleDelete(cls.id)}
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
        <h1 className="text-xl font-bold text-gray-800">班级管理</h1>
        <Button type="primary" icon={<PlusOutlined />} onClick={handleAdd}>新增班级</Button>
      </div>

      <Table
        rowKey="id"
        columns={columns}
        dataSource={classes}
        loading={loading}
        pagination={false}
        locale={{ emptyText: '暂无班级' }}
      />

      <Modal
        title={editingClass ? '编辑班级' : '新增班级'}
        open={modalOpen}
        onOk={handleSubmit}
        onCancel={() => { setModalOpen(false); form.resetFields() }}
        confirmLoading={submitting}
        okText={editingClass ? '保存' : '创建'}
        cancelText="取消"
      >
        <Form form={form} layout="vertical" className="mt-4">
          <Form.Item name="name" label="班级名称" rules={[{ required: true, message: '请输入班级名称' }]}>
            <Input placeholder="如：高三1班" />
          </Form.Item>
          {editingClass && (
            <Form.Item name="headTeacherId" label="班主任">
              <Select
                allowClear
                placeholder="选择班主任"
                options={teachers.map((t) => ({ label: t.name, value: t.id }))}
              />
            </Form.Item>
          )}
        </Form>
      </Modal>
    </div>
  )
}
