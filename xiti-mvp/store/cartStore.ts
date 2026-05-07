import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export interface CartItem {
  id: string
  content: string        // 题目内容（HTML）
  questionType: string
  difficulty: number
  score: number          // 分值（可编辑）
  isObjective: boolean
}

interface CartStore {
  items: CartItem[]
  addItem: (item: Omit<CartItem, 'score'>) => void
  removeItem: (id: string) => void
  updateScore: (id: string, score: number) => void
  reorder: (activeId: string, overId: string) => void
  clear: () => void
  totalScore: () => number
}

export const useCartStore = create<CartStore>()(
  persist(
    (set, get) => ({
      items: [],

      addItem: (item) => {
        const exists = get().items.some((i) => i.id === item.id)
        if (exists) return
        const defaultScore = item.isObjective ? 5 : 10
        set((s) => ({ items: [...s.items, { ...item, score: defaultScore }] }))
      },

      removeItem: (id) =>
        set((s) => ({ items: s.items.filter((i) => i.id !== id) })),

      updateScore: (id, score) =>
        set((s) => ({
          items: s.items.map((i) => (i.id === id ? { ...i, score } : i)),
        })),

      reorder: (activeId, overId) => {
        set((s) => {
          const items = [...s.items]
          const from = items.findIndex((i) => i.id === activeId)
          const to = items.findIndex((i) => i.id === overId)
          if (from === -1 || to === -1) return s
          const [moved] = items.splice(from, 1)
          items.splice(to, 0, moved)
          return { items }
        })
      },

      clear: () => set({ items: [] }),

      totalScore: () => get().items.reduce((sum, i) => sum + i.score, 0),
    }),
    {
      name: 'yixuetong-cart',
    },
  ),
)
