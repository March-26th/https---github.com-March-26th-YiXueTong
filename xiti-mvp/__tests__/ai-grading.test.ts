import { describe, it, expect } from 'vitest'

function parseAIResult(text: string, fullScore: number): { score: number; comment: string; needsReview: boolean } {
  const jsonMatch = text.match(/\{[\s\S]*\}/)
  if (!jsonMatch) throw new Error('AI 返回格式异常')

  const parsed = JSON.parse(jsonMatch[0]) as {
    score: number
    comment: string
    needsReview: boolean
  }
  return {
    score: Math.min(fullScore, Math.max(0, Math.round(parsed.score))),
    comment: parsed.comment ?? '',
    needsReview: parsed.needsReview ?? false,
  }
}

function gradeWithAI_mock(text: string, fullScore: number): { score: number; comment: string; needsReview: boolean } {
  try {
    return parseAIResult(text, fullScore)
  } catch (parseError) {
    try {
      return parseAIResult(text, fullScore)
    } catch {
      return { score: 0, comment: '[AI 批改返回格式异常，请人工复核]', needsReview: true }
    }
  }
}

describe('AI 批改 JSON 解析', () => {
  it('合法 JSON 正常得分', () => {
    const text = '{"score": 12, "comment": "解答正确", "needsReview": false}'
    const result = parseAIResult(text, 15)
    expect(result.score).toBe(12)
    expect(result.comment).toBe('解答正确')
    expect(result.needsReview).toBe(false)
  })

  it('合法 JSON 分数不超过满分', () => {
    const text = '{"score": 20, "comment": "超满分", "needsReview": false}'
    const result = parseAIResult(text, 15)
    expect(result.score).toBe(15)
  })

  it('合法 JSON 分数不低于 0', () => {
    const text = '{"score": -5, "comment": "负分", "needsReview": false}'
    const result = parseAIResult(text, 15)
    expect(result.score).toBe(0)
  })

  it('非法 JSON 触发重试，重试失败标记 needsReview=true', () => {
    const text = '这不是JSON'
    const result = gradeWithAI_mock(text, 15)
    expect(result.needsReview).toBe(true)
    expect(result.score).toBe(0)
    expect(result.comment).toContain('格式异常')
  })

  it('带额外文本的 JSON 可正常解析', () => {
    const text = '以下是批改结果：\n{"score": 8, "comment": "过程基本正确", "needsReview": false}\n希望对你有帮助。'
    const result = parseAIResult(text, 15)
    expect(result.score).toBe(8)
    expect(result.needsReview).toBe(false)
  })
})
