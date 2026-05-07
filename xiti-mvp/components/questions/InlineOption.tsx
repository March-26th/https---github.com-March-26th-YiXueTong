'use client'

import { useState, useRef, useEffect, useImperativeHandle, forwardRef } from 'react'
import { Input } from 'antd'
import MathContent from '@/components/MathContent'

interface InlineOptionProps {
  label: 'A' | 'B' | 'C' | 'D'
  value?: string
  onChange?: (value: string) => void
  onNext?: () => void
}

export interface InlineOptionRef {
  startEditing: () => void
}

const InlineOption = forwardRef<InlineOptionRef, InlineOptionProps>(
  function InlineOption({ label, value = '', onChange, onNext }, ref) {
    const [editing, setEditing] = useState(false)
    const inputRef = useRef<HTMLInputElement>(null)

    useImperativeHandle(ref, () => ({
      startEditing: () => setEditing(true),
    }))

    useEffect(() => {
      if (editing && inputRef.current) {
        inputRef.current.focus()
        inputRef.current.select()
      }
    }, [editing])

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      onChange?.(e.target.value)
    }

    const handleBlur = () => {
      setEditing(false)
    }

    const handleKeyDown = (e: React.KeyboardEvent) => {
      if (e.key === 'Enter') {
        e.preventDefault()
        setEditing(false)
        onNext?.()
      }
      if (e.key === 'Escape') {
        setEditing(false)
      }
    }

    if (editing) {
      return (
        <div className="flex items-center gap-1.5 border border-blue-400 rounded-md px-2 py-1 bg-blue-50/50">
          <span className="font-semibold text-gray-500 shrink-0">{label}.</span>
          <Input
            ref={inputRef as never}
            value={value}
            onChange={handleChange}
            onBlur={handleBlur}
            onKeyDown={handleKeyDown}
            variant="borderless"
            size="small"
            placeholder="输入 LaTeX，如 $-1$"
            className="flex-1"
          />
        </div>
      )
    }

    return (
      <div
        className="flex items-center gap-1.5 border border-transparent hover:border-gray-300 rounded-md px-2 py-1 cursor-pointer transition-colors"
        onClick={() => setEditing(true)}
      >
        <span className="font-semibold text-gray-500 shrink-0">{label}.</span>
        {value ? (
          <div className="inline-option-preview">
            <MathContent content={value} />
          </div>
        ) : (
          <span className="text-gray-400 text-sm">点击输入选项</span>
        )}
      </div>
    )
  }
)

export default InlineOption
