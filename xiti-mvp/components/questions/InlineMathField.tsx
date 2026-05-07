'use client'

import { useState, useRef, useEffect, useImperativeHandle, forwardRef } from 'react'
import MathContent from '@/components/MathContent'

interface InlineMathFieldProps {
  value?: string
  onChange?: (value: string) => void
  placeholder?: string
  minRows?: number
}

export interface InlineMathFieldRef {
  startEditing: () => void
  insertAtCursor: (text: string) => void
}

const InlineMathField = forwardRef<InlineMathFieldRef, InlineMathFieldProps>(
  function InlineMathField({ value = '', onChange, placeholder, minRows = 3 }, ref) {
    const [editing, setEditing] = useState(false)
    const textareaRef = useRef<HTMLTextAreaElement>(null)
    const lastCursorPos = useRef(value.length)

    useImperativeHandle(ref, () => ({
      startEditing: () => setEditing(true),
      insertAtCursor: (text: string) => {
        const pos = lastCursorPos.current
        const newValue = value.slice(0, pos) + text + value.slice(pos)
        lastCursorPos.current = pos + text.length
        onChange?.(newValue)
        if (!editing) setEditing(true)
        requestAnimationFrame(() => {
          const ta = textareaRef.current
          if (ta) ta.selectionStart = ta.selectionEnd = pos + text.length
        })
      },
    }))

    useEffect(() => {
      if (editing && textareaRef.current) {
        textareaRef.current.focus()
        const pos = Math.min(lastCursorPos.current, value.length)
        textareaRef.current.setSelectionRange(pos, pos)
      }
    }, [editing, value.length])

    const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
      lastCursorPos.current = e.target.selectionStart ?? e.target.value.length
      onChange?.(e.target.value)
    }

    const handleBlur = () => {
      if (textareaRef.current) {
        lastCursorPos.current = textareaRef.current.selectionStart ?? value.length
      }
      setEditing(false)
    }

    const handleKeyDown = (e: React.KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        setEditing(false)
      }
    }

    const handleKeyUp = (e: React.KeyboardEvent) => {
      const ta = e.target as HTMLTextAreaElement
      lastCursorPos.current = ta.selectionStart ?? ta.value.length
    }

    const handleClick = () => {
      if (textareaRef.current) {
        lastCursorPos.current = textareaRef.current.selectionStart ?? value.length
      }
    }

    if (editing) {
      return (
        <div className="border border-blue-400 rounded-lg p-2 bg-blue-50/50">
          <textarea
            ref={textareaRef}
            value={value}
            onChange={handleChange}
            onBlur={handleBlur}
            onKeyDown={handleKeyDown}
            onKeyUp={handleKeyUp}
            onClick={handleClick}
            placeholder={placeholder ?? '输入内容，用 $...$ 插入公式'}
            rows={minRows}
            className="w-full resize-y border-none outline-none bg-transparent text-sm text-gray-800 placeholder-gray-400"
          />
        </div>
      )
    }

    return (
      <div
        className="border border-transparent hover:border-gray-300 rounded-lg p-2 cursor-pointer transition-colors min-h-[40px]"
        onClick={() => setEditing(true)}
      >
        {value ? (
          <div className="math-field-preview">
            <MathContent content={value} />
          </div>
        ) : (
          <span className="text-gray-400 text-sm">{placeholder ?? '点击输入内容'}</span>
        )}
      </div>
    )
  }
)

export default InlineMathField
