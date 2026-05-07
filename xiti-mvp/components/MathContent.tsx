'use client'

import ReactMarkdown from 'react-markdown'
import remarkMath from 'remark-math'
import rehypeKatex from 'rehype-katex'
import katex from 'katex'
import 'katex/dist/katex.min.css'

const CJK_PUNCT = '。，、；：！？）」』】〕》〉〟》」』】〕〉'
const CJK_PUNCT_RE = new RegExp(`^[${CJK_PUNCT}]`)
const CJK_PUNCT_IN_TEXT_RE = new RegExp(`([\\s\\S])([${CJK_PUNCT}])`, 'g')

function preprocessContent(raw: string): string {
  const text = raw.replace(/<[^>]+>/g, '')
  return text.replace(/(\$[^$]*\$)|(___+)/g, (m, math, blanks) => {
    if (blanks) return blanks.replace(/_/g, '\\_')
    return m
  })
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

function renderInlineHtml(raw: string): string {
  const processed = preprocessContent(raw)
  const parts = processed.split(/(\$[^$]+\$)/g)

  let html = ''
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i]

    if (part.startsWith('$') && part.endsWith('$')) {
      const math = part.slice(1, -1)
      let katexHtml: string
      try {
        katexHtml = katex.renderToString(math, { throwOnError: false })
      } catch {
        katexHtml = escapeHtml(part)
      }

      const nextPart = parts[i + 1]
      if (nextPart && CJK_PUNCT_RE.test(nextPart)) {
        const punct = escapeHtml(nextPart[0])
        const rest = nextPart.slice(1)
        html += `<span style="white-space:nowrap">${katexHtml}${punct}</span>`
        parts[i + 1] = rest
      } else {
        html += katexHtml
      }
    } else if (part) {
      html += escapeHtml(part).replace(
        CJK_PUNCT_IN_TEXT_RE,
        '<span style="white-space:nowrap">$1$2</span>',
      )
    }
  }

  return html
}

export default function MathContent({ content, inline }: { content: string; inline?: boolean }) {
  if (inline) {
    return (
      <span
        className="text-gray-800"
        style={{ fontSize: 'inherit' }}
        dangerouslySetInnerHTML={{ __html: renderInlineHtml(content) }}
      />
    )
  }
  return (
    <div className="prose prose-sm max-w-none text-gray-800">
      <ReactMarkdown remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]}>
        {preprocessContent(content)}
      </ReactMarkdown>
    </div>
  )
}
