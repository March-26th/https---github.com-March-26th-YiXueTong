'use client'

import { useEditor, EditorContent } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import Mathematics from '@tiptap/extension-mathematics'
import Placeholder from '@tiptap/extension-placeholder'
import 'katex/dist/katex.min.css'

interface Props {
  content: string
  onChange: (html: string) => void
  placeholder?: string
}

export default function MathEditor({ content, onChange, placeholder }: Props) {
  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit,
      Mathematics,
      Placeholder.configure({ placeholder: placeholder ?? '输入题目内容，用 $...$ 插入公式' }),
    ],
    content,
    onUpdate({ editor }) {
      onChange(editor.getHTML())
    },
  })

  return (
    <div className="border border-gray-300 rounded-lg overflow-hidden">
      <EditorContent
        editor={editor}
        className="prose max-w-none p-3 min-h-[140px] focus-within:ring-2 focus-within:ring-blue-500 focus-within:ring-inset"
      />
    </div>
  )
}
