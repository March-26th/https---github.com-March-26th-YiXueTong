'use client'

import { useCallback } from 'react'
import { Button, Select, InputNumber, Space, Card } from 'antd'
import { PlusOutlined, UpOutlined, DownOutlined, DeleteOutlined } from '@ant-design/icons'
import InlineMathField, { type InlineMathFieldRef } from './InlineMathField'
import InlineOption, { type InlineOptionRef } from './InlineOption'

const { Option } = Select

const SUB_TYPE_LABELS: Record<string, string> = {
  SINGLE_CHOICE: '单选题',
  MULTIPLE_CHOICE: '多选题',
  FILL_IN_BLANK: '填空题',
  SHORT_ANSWER: '解答题',
  ESSAY: '论述题',
}

const OPTION_LABELS = ['A', 'B', 'C', 'D'] as const

export interface SubQuestionData {
  subType: string
  subContent: string
  score: number
  answer: string
  acceptAnswers?: string[]
  rubric?: string
  options?: { A: string; B: string; C: string; D: string }
  multiAnswer?: string[]
}

interface SubQuestionCardProps {
  index: number
  total: number
  data: SubQuestionData
  allowedTypes: string[]
  onChange: (index: number, data: SubQuestionData) => void
  onRemove: (index: number) => void
  onMoveUp: (index: number) => void
  onMoveDown: (index: number) => void
}

export default function SubQuestionCard({
  index,
  total,
  data,
  allowedTypes,
  onChange,
  onRemove,
  onMoveUp,
  onMoveDown,
}: SubQuestionCardProps) {
  const update = useCallback(
    (partial: Partial<SubQuestionData>) => {
      onChange(index, { ...data, ...partial })
    },
    [index, data, onChange],
  )

  return (
    <Card
      size="small"
      className="border-l-4 border-l-blue-400"
      title={
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold text-gray-600">第 {index + 1} 题</span>
            <Select
              value={data.subType}
              onChange={(v) => {
                const reset: Partial<SubQuestionData> = { subType: v }
                if (v === 'SINGLE_CHOICE' || v === 'MULTIPLE_CHOICE') {
                  reset.options = data.options ?? { A: '', B: '', C: '', D: '' }
                  reset.answer = v === 'MULTIPLE_CHOICE' ? '' : ''
                  reset.multiAnswer = v === 'MULTIPLE_CHOICE' ? [] : undefined
                } else if (v === 'FILL_IN_BLANK') {
                  reset.answer = ''
                  reset.acceptAnswers = []
                } else {
                  reset.answer = ''
                  reset.rubric = ''
                }
                update(reset)
              }}
              style={{ width: 100 }}
              size="small"
            >
              {allowedTypes
                .filter((t) => t !== 'COMPREHENSION')
                .map((t) => (
                  <Option key={t} value={t}>
                    {SUB_TYPE_LABELS[t] ?? t}
                  </Option>
                ))}
            </Select>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-gray-500">分值</span>
            <InputNumber
              min={1}
              max={50}
              value={data.score}
              onChange={(v) => update({ score: v ?? 1 })}
              size="small"
              style={{ width: 60 }}
            />
            <Space size={0}>
              <Button
                size="small"
                type="text"
                icon={<UpOutlined />}
                disabled={index === 0}
                onClick={() => onMoveUp(index)}
              />
              <Button
                size="small"
                type="text"
                icon={<DownOutlined />}
                disabled={index === total - 1}
                onClick={() => onMoveDown(index)}
              />
            </Space>
            <Button
              size="small"
              type="text"
              danger
              icon={<DeleteOutlined />}
              onClick={() => onRemove(index)}
            />
          </div>
        </div>
      }
    >
      <div className="space-y-3">
        <div>
          <div className="text-xs text-gray-500 mb-1">小题题干（支持 $LaTeX$ 公式）</div>
          <InlineMathField
            value={data.subContent}
            onChange={(v) => update({ subContent: v })}
            placeholder="输入小题题干"
            minRows={2}
          />
        </div>

        {(data.subType === 'SINGLE_CHOICE' || data.subType === 'MULTIPLE_CHOICE') && (
          <>
            <div>
              <div className="text-xs text-gray-500 mb-1">选项</div>
              <div className="space-y-1">
                {OPTION_LABELS.map((label) => (
                  <div key={label} className="flex items-center gap-2">
                    <span className="text-sm font-medium text-gray-600 w-4">{label}</span>
                    <InlineMathField
                      value={data.options?.[label] ?? ''}
                      onChange={(v) =>
                        update({ options: { ...data.options, [label]: v } as { A: string; B: string; C: string; D: string } })
                      }
                      placeholder={`选项 ${label}`}
                      minRows={1}
                    />
                  </div>
                ))}
              </div>
            </div>
            <div>
              <div className="text-xs text-gray-500 mb-1">正确答案</div>
              {data.subType === 'SINGLE_CHOICE' ? (
                <Select
                  value={data.answer || undefined}
                  onChange={(v) => update({ answer: v })}
                  placeholder="选择正确选项"
                  style={{ width: 80 }}
                  size="small"
                >
                  {OPTION_LABELS.map((o) => (
                    <Option key={o} value={o}>
                      {o}
                    </Option>
                  ))}
                </Select>
              ) : (
                <Select
                  mode="multiple"
                  value={data.multiAnswer ?? []}
                  onChange={(v) => update({ multiAnswer: v, answer: v.sort().join(',') })}
                  placeholder="选择正确选项（可多选）"
                  style={{ minWidth: 160 }}
                  size="small"
                >
                  {OPTION_LABELS.map((o) => (
                    <Option key={o} value={o}>
                      {o}
                    </Option>
                  ))}
                </Select>
              )}
            </div>
          </>
        )}

        {data.subType === 'FILL_IN_BLANK' && (
          <div>
            <div className="text-xs text-gray-500 mb-1">标准答案</div>
            <InlineMathField
              value={data.answer}
              onChange={(v) => update({ answer: v })}
              placeholder="输入标准答案"
              minRows={1}
            />
            <div className="text-xs text-gray-400 mt-1">可接受答案（逗号分隔）</div>
            <InlineMathField
              value={data.acceptAnswers?.join(', ') ?? ''}
              onChange={(v) =>
                update({
                  acceptAnswers: v
                    .split(',')
                    .map((s) => s.trim())
                    .filter(Boolean),
                })
              }
              placeholder="如：-1, 负一"
              minRows={1}
            />
          </div>
        )}

        {(data.subType === 'SHORT_ANSWER' || data.subType === 'ESSAY') && (
          <div>
            <div className="text-xs text-gray-500 mb-1">标准答案</div>
            <InlineMathField
              value={data.answer}
              onChange={(v) => update({ answer: v })}
              placeholder="输入标准答案"
              minRows={2}
            />
            <div className="text-xs text-gray-400 mt-1">评分要点（每行一条）</div>
            <InlineMathField
              value={data.rubric ?? ''}
              onChange={(v) => update({ rubric: v })}
              placeholder="如：&#10;求导正确&#10;结论完整"
              minRows={2}
            />
          </div>
        )}
      </div>
    </Card>
  )
}
