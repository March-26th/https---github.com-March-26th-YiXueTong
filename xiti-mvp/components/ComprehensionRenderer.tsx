'use client'

import MathContent from './MathContent'

export interface ComprehensionPart {
  order: number
  subContent?: string
  answer: string
  subType?: string
  score?: number
  acceptAnswers?: string[]
  rubric?: string[]
}

interface ComprehensionRendererProps {
  content: string
  parts: ComprehensionPart[]
  showAnswers?: boolean
  inline?: boolean
}

const SUB_TYPE_LABELS: Record<string, string> = {
  SINGLE_CHOICE: '单选',
  MULTIPLE_CHOICE: '多选',
  FILL_IN_BLANK: '填空',
  SHORT_ANSWER: '解答',
  ESSAY: '论述',
}

export default function ComprehensionRenderer({
  content,
  parts,
  showAnswers = false,
  inline = false,
}: ComprehensionRendererProps) {
  if (inline) {
    return (
      <span>
        <MathContent content={content.length > 80 ? content.substring(0, 80) + '…' : content} inline />
        <span className="text-xs text-gray-400 ml-1">（含 {parts.length} 小题）</span>
      </span>
    )
  }

  return (
    <div>
      <MathContent content={content} />
      <div className="mt-3 space-y-2">
        {parts.map((part, i) => (
          <div key={i} className="pl-4 border-l-2 border-blue-200">
            <div className="flex items-center gap-2 mb-1">
              <span className="text-xs font-semibold text-gray-500">第 {i + 1} 题</span>
              {part.subType && (
                <span className="text-xs text-gray-400">({SUB_TYPE_LABELS[part.subType] ?? part.subType})</span>
              )}
              {part.score != null && (
                <span className="text-xs text-gray-400">{part.score} 分</span>
              )}
            </div>
            {part.subContent && <MathContent content={part.subContent} />}
            {showAnswers && (
              <div className="mt-1 text-sm text-green-700 bg-green-50 rounded px-2 py-1">
                <span className="font-medium">答案：</span>
                {part.answer}
                {part.acceptAnswers?.length ? (
                  <span className="text-xs text-gray-500 ml-2">
                    （可接受：{part.acceptAnswers.join('、')}）
                  </span>
                ) : null}
                {part.rubric?.length ? (
                  <div className="text-xs text-gray-500 mt-1">
                    评分要点：{part.rubric.join('；')}
                  </div>
                ) : null}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}
