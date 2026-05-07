'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button, Input, Select, InputNumber, Space, Tag, message, Popconfirm } from 'antd'
import { apiPost } from '@/lib/api/client'
import { DeleteOutlined } from '@ant-design/icons'
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { useCartStore, type CartItem } from '@/store/cartStore'
import MathContent from '@/components/MathContent'
import ComprehensionRenderer from '@/components/ComprehensionRenderer'

const { Option } = Select

const TYPE_LABEL: Record<string, string> = { SINGLE_CHOICE: '单选', FILL_IN_BLANK: '填空', SHORT_ANSWER: '解答' }

function SortableRow({ item, onRemove, onScoreChange }: {
  item: CartItem
  onRemove: (id: string) => void
  onScoreChange: (id: string, score: number) => void
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: item.id })

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`flex items-start gap-3 border rounded-lg p-3 bg-white ${isDragging ? 'shadow-lg opacity-80' : ''}`}
    >
      {/* 拖拽把手 */}
      <span
        {...attributes}
        {...listeners}
        className="text-gray-300 cursor-grab mt-1 select-none text-lg leading-none"
      >
        ⠿
      </span>

      {/* 题目内容 */}
      <div className="flex-1 min-w-0">
        <div className="line-clamp-2">
          {item.questionType === 'COMPREHENSION' ? (
            <ComprehensionRenderer
              content={item.content}
              parts={item.answer ? (item.answer as { parts: Array<{ order: number; subContent?: string; answer: string; subType?: string; score?: number }> })?.parts ?? [] : []}
              inline
            />
          ) : (
            <MathContent content={item.content} />
          )}
        </div>
        <div className="flex items-center gap-2 mt-2">
          <Tag>{TYPE_LABEL[item.questionType] ?? item.questionType}</Tag>
          <span className="text-xs text-gray-500">分值：</span>
          <InputNumber
            size="small" min={0} max={100} value={item.score} style={{ width: 64 }}
            onChange={(v) => onScoreChange(item.id, v ?? 0)}
          />
          <span className="text-xs text-gray-400">分</span>
        </div>
      </div>

      <Popconfirm title="从组卷中移除？" onConfirm={() => onRemove(item.id)} okText="移除" cancelText="取消">
        <Button size="small" type="text" danger icon={<DeleteOutlined />} />
      </Popconfirm>
    </div>
  )
}

export default function ComposePage() {
  const router = useRouter()
  const { items, removeItem, updateScore, reorder, clear, totalScore } = useCartStore()
  const [title, setTitle] = useState('')
  const [subject, setSubject] = useState('MATHEMATICS')
  const [submitting, setSubmitting] = useState(false)

  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event
    if (over && active.id !== over.id) {
      reorder(String(active.id), String(over.id))
    }
  }

  const handleCreate = async () => {
    if (!title.trim()) { message.warning('请填写试卷标题'); return }
    if (items.length === 0) { message.warning('试题篮为空'); return }

    setSubmitting(true)
    try {
      await apiPost('/api/papers', {
        title: title.trim(),
        subject,
        questions: items.map((item) => ({
          questionId: item.id,
          score: item.score,
          isObjective: item.isObjective,
        })),
      })
      message.success('试卷已创建')
      clear()
      router.push('/dashboard/papers')
    } catch {
      // apiPost already shows message.error
    } finally {
      setSubmitting(false)
    }
  }

  if (items.length === 0) {
    return (
      <div className="p-6 text-center">
        <p className="text-gray-400 mb-4">试题篮为空，请先在题库中加入题目</p>
        <Button onClick={() => router.push('/dashboard/questions')}>返回题库</Button>
      </div>
    )
  }

  return (
    <div className="p-6 max-w-3xl">
      <h1 className="text-xl font-bold mb-6 text-gray-800">组卷</h1>

      {/* 试卷基本信息 */}
      <div className="bg-white border rounded-xl p-4 mb-6 space-y-3">
        <div className="flex items-center gap-3">
          <label className="text-sm font-medium text-gray-700 w-20 shrink-0">试卷标题</label>
          <Input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="例：高三数学月考（第三次）"
            className="flex-1"
          />
        </div>
        <div className="flex items-center gap-3">
          <label className="text-sm font-medium text-gray-700 w-20 shrink-0">学科</label>
          <Select value={subject} onChange={setSubject} style={{ width: 140 }}>
            <Option value="MATHEMATICS">数学</Option>
            <Option value="PHYSICS">物理</Option>
            <Option value="CHEMISTRY">化学</Option>
          </Select>
        </div>
      </div>

      {/* 题目列表（可拖拽） */}
      <div className="mb-4 flex items-center justify-between">
        <span className="text-sm text-gray-600">
          共 {items.length} 题，总分 <span className="font-semibold text-blue-600">{totalScore()} 分</span>
        </span>
        <span className="text-xs text-gray-400">拖动左侧 ⠿ 调整顺序</span>
      </div>

      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
        <SortableContext items={items.map((i) => i.id)} strategy={verticalListSortingStrategy}>
          <div className="space-y-2">
            {items.map((item) => (
              <SortableRow
                key={item.id}
                item={item}
                onRemove={removeItem}
                onScoreChange={updateScore}
              />
            ))}
          </div>
        </SortableContext>
      </DndContext>

      <div className="mt-6 flex justify-between">
        <Button onClick={() => router.push('/dashboard/questions')}>继续选题</Button>
        <Space>
          <Popconfirm title="清空试题篮？" onConfirm={clear} okText="清空" cancelText="取消">
            <Button danger>清空</Button>
          </Popconfirm>
          <Button type="primary" loading={submitting} onClick={handleCreate}>
            创建试卷
          </Button>
        </Space>
      </div>
    </div>
  )
}
