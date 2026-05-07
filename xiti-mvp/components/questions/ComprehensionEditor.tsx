'use client'

import { useCallback } from 'react'
import { Button } from 'antd'
import { PlusOutlined } from '@ant-design/icons'
import SubQuestionCard, { type SubQuestionData } from './SubQuestionCard'
import InlineMathField from './InlineMathField'

interface ComprehensionEditorProps {
  material: string
  subQuestions: SubQuestionData[]
  allowedTypes: string[]
  onMaterialChange: (value: string) => void
  onSubQuestionsChange: (subQuestions: SubQuestionData[]) => void
}

function createDefaultSub(allowedTypes: string[]): SubQuestionData {
  const basicTypes = allowedTypes.filter((t) => t !== 'COMPREHENSION')
  const defaultType = basicTypes[0] ?? 'SINGLE_CHOICE'
  return {
    subType: defaultType,
    subContent: '',
    score: 5,
    answer: '',
    acceptAnswers: [],
    rubric: '',
    options: defaultType === 'SINGLE_CHOICE' || defaultType === 'MULTIPLE_CHOICE'
      ? { A: '', B: '', C: '', D: '' }
      : undefined,
  }
}

export default function ComprehensionEditor({
  material,
  subQuestions,
  allowedTypes,
  onMaterialChange,
  onSubQuestionsChange,
}: ComprehensionEditorProps) {
  const handleSubChange = useCallback(
    (index: number, data: SubQuestionData) => {
      const next = [...subQuestions]
      next[index] = data
      onSubQuestionsChange(next)
    },
    [subQuestions, onSubQuestionsChange],
  )

  const handleRemove = useCallback(
    (index: number) => {
      onSubQuestionsChange(subQuestions.filter((_, i) => i !== index))
    },
    [subQuestions, onSubQuestionsChange],
  )

  const handleMoveUp = useCallback(
    (index: number) => {
      if (index === 0) return
      const next = [...subQuestions]
      ;[next[index - 1], next[index]] = [next[index], next[index - 1]]
      onSubQuestionsChange(next)
    },
    [subQuestions, onSubQuestionsChange],
  )

  const handleMoveDown = useCallback(
    (index: number) => {
      if (index === subQuestions.length - 1) return
      const next = [...subQuestions]
      ;[next[index], next[index + 1]] = [next[index + 1], next[index]]
      onSubQuestionsChange(next)
    },
    [subQuestions, onSubQuestionsChange],
  )

  const handleAdd = useCallback(() => {
    onSubQuestionsChange([...subQuestions, createDefaultSub(allowedTypes)])
  }, [subQuestions, allowedTypes, onSubQuestionsChange])

  return (
    <div className="space-y-4">
      <div>
        <div className="text-sm font-medium text-gray-700 mb-1">题干 / 阅读材料</div>
        <InlineMathField
          value={material}
          onChange={onMaterialChange}
          placeholder="输入阅读材料或共用题干（支持 $LaTeX$ 公式）"
          minRows={4}
        />
      </div>

      <div className="text-sm font-medium text-gray-700">小题</div>

      <div className="space-y-3">
        {subQuestions.map((sq, i) => (
          <SubQuestionCard
            key={i}
            index={i}
            total={subQuestions.length}
            data={sq}
            allowedTypes={allowedTypes}
            onChange={handleSubChange}
            onRemove={handleRemove}
            onMoveUp={handleMoveUp}
            onMoveDown={handleMoveDown}
          />
        ))}
      </div>

      <Button
        type="dashed"
        block
        icon={<PlusOutlined />}
        onClick={handleAdd}
      >
        添加小题
      </Button>
    </div>
  )
}
