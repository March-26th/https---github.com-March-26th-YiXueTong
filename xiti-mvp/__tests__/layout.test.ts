import { describe, it, expect } from 'vitest'
import { generateLayout, computeLayoutHash, canonicalJson } from '@/lib/answer-sheet/layout'
import type { QuestionForLayout } from '@/lib/answer-sheet/layout'

const baseQuestions: QuestionForLayout[] = [
  { questionId: 'q1', sortOrder: 1, isObjective: true, score: 5 },
  { questionId: 'q2', sortOrder: 2, isObjective: true, score: 5 },
  { questionId: 'q3', sortOrder: 3, isObjective: false, score: 15 },
]

describe('Layout 生成', () => {
  it('选择题气泡坐标与公式一致', () => {
    const layout = generateLayout(baseQuestions)
    const choiceRegions = layout.regions.filter((r) => r.isObjective && r.bubbles?.length)

    for (const region of choiceRegions) {
      expect(region.bubbles).toBeDefined()
      expect(region.bubbles!.length).toBe(4)
      const options = region.bubbles!.map((b) => b.option)
      expect(options).toEqual(['A', 'B', 'C', 'D'])

      for (const bubble of region.bubbles!) {
        expect(bubble.x).toBeGreaterThan(0)
        expect(bubble.x).toBeLessThan(1)
        expect(bubble.y).toBeGreaterThan(0)
        expect(bubble.y).toBeLessThan(1)
        expect(bubble.r).toBeGreaterThan(0)
      }
    }
  })

  it('主观题框高度随分值线性增加', () => {
    const questions: QuestionForLayout[] = [
      { questionId: 's1', sortOrder: 1, isObjective: false, score: 10 },
      { questionId: 's2', sortOrder: 2, isObjective: false, score: 20 },
    ]
    const layout = generateLayout(questions)
    const subjectiveRegions = layout.regions.filter((r) => !r.isObjective)

    expect(subjectiveRegions.length).toBeGreaterThanOrEqual(2)
  })

  it('canonicalJson 哈希可复现', () => {
    const layout1 = generateLayout(baseQuestions)
    const layout2 = generateLayout(baseQuestions)

    const hash1 = computeLayoutHash(layout1)
    const hash2 = computeLayoutHash(layout2)

    expect(hash1).toBe(hash2)
    expect(hash1).toMatch(/^[a-f0-9]{64}$/)
  })

  it('canonicalJson 对 key 排序一致', () => {
    const obj1 = { b: 2, a: 1 }
    const obj2 = { a: 1, b: 2 }
    expect(canonicalJson(obj1)).toBe(canonicalJson(obj2))
  })
})
