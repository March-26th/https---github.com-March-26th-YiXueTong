import { describe, it, expect } from 'vitest'

interface BubbleResult {
  option: string
  fillRatio: number
}

function determineChoice(
  fillRatios: Record<string, number>,
  options: readonly string[] = ['A', 'B', 'C', 'D'] as const,
  minFilledRatio: number = 0.15,
  minGapRatio: number = 0.08,
): { studentAnswer: string; confidence: number; needsReview: boolean } {
  const sorted = options.slice().sort((a, b) => (fillRatios[b] ?? 0) - (fillRatios[a] ?? 0))
  const top = fillRatios[sorted[0]] ?? 0
  const second = fillRatios[sorted[1]] ?? 0

  if (top < minFilledRatio) {
    return { studentAnswer: '', confidence: 0, needsReview: true }
  }
  if (top - second < minGapRatio) {
    return { studentAnswer: sorted[0], confidence: top - second, needsReview: true }
  }
  return { studentAnswer: sorted[0], confidence: Math.min(1, (top - second) * 5), needsReview: false }
}

describe('OMR 选择题判定逻辑', () => {
  it('全未填 — 所有选项填充率低于阈值', () => {
    const result = determineChoice({ A: 0.02, B: 0.03, C: 0.01, D: 0.02 })
    expect(result.studentAnswer).toBe('')
    expect(result.needsReview).toBe(true)
    expect(result.confidence).toBe(0)
  })

  it('正常填涂 — 单个选项填充率明显高于其他', () => {
    const result = determineChoice({ A: 0.05, B: 0.85, C: 0.03, D: 0.04 })
    expect(result.studentAnswer).toBe('B')
    expect(result.needsReview).toBe(false)
    expect(result.confidence).toBeGreaterThan(0)
  })

  it('涂改多涂 — 多个选项填充率接近', () => {
    const result = determineChoice({ A: 0.70, B: 0.72, C: 0.05, D: 0.03 })
    expect(result.needsReview).toBe(true)
  })

  it('填涂 A 正常识别', () => {
    const result = determineChoice({ A: 0.90, B: 0.05, C: 0.03, D: 0.04 })
    expect(result.studentAnswer).toBe('A')
    expect(result.needsReview).toBe(false)
  })

  it('填涂 D 正常识别', () => {
    const result = determineChoice({ A: 0.03, B: 0.04, C: 0.05, D: 0.88 })
    expect(result.studentAnswer).toBe('D')
    expect(result.needsReview).toBe(false)
  })
})
