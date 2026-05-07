export interface ChoiceOptions {
  A: string
  B: string
  C: string
  D: string
}

export interface ParsedChoiceContent {
  stem: string
  options: ChoiceOptions
}

function stripHtml(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>\s*<p>/gi, '\n\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<p>/gi, '')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .trim()
}

export function parseChoiceContent(content: string): ParsedChoiceContent {
  const text = content.includes('<') ? stripHtml(content) : content

  const match = text.match(/\n\nA\.[\s]/)
  if (!match || match.index === undefined) {
    return {
      stem: text.trim(),
      options: { A: '', B: '', C: '', D: '' },
    }
  }

  const stem = text.slice(0, match.index).trim()
  const optionsText = text.slice(match.index).trim()

  const optionPattern = /^([A-D])\.\s*/gm
  const splits: { label: string; start: number; textStart: number }[] = []
  let m: RegExpExecArray | null
  while ((m = optionPattern.exec(optionsText)) !== null) {
    splits.push({
      label: m[1],
      start: m.index,
      textStart: m.index + m[0].length,
    })
  }

  const options: ChoiceOptions = { A: '', B: '', C: '', D: '' }
  for (let i = 0; i < splits.length; i++) {
    const end = i + 1 < splits.length ? splits[i + 1].start : optionsText.length
    const value = optionsText.slice(splits[i].textStart, end).trim()
    options[splits[i].label as keyof ChoiceOptions] = value
  }

  return { stem, options }
}

export interface FillBlankAnswer {
  order: number
  answer: string
  acceptAnswers?: string[]
}

export interface ParsedFillContent {
  content: string
  blankCount: number
}

const BLANK_MARKER = '___'
const BLANK_REGEX = /(?<!\w)___(?!\w)/g

export function countBlanks(content: string): number {
  return (content.match(BLANK_REGEX) || []).length
}

export function parseFillContent(content: string): ParsedFillContent {
  return { content, blankCount: countBlanks(content) }
}

export function assembleFillAnswer(answers: FillBlankAnswer[]): object {
  return {
    parts: answers.map((a) => ({
      order: a.order,
      answer: a.answer,
      ...(a.acceptAnswers?.length ? { acceptAnswers: a.acceptAnswers } : {}),
    })),
  }
}

export function parseFillAnswer(answerJson: { parts: Array<{ order: number; answer: string; acceptAnswers?: string[] }> }): FillBlankAnswer[] {
  if (!answerJson?.parts) return []
  return answerJson.parts.map((p) => ({
    order: p.order,
    answer: p.answer,
    acceptAnswers: p.acceptAnswers,
  }))
}

export { BLANK_MARKER }

export function assembleChoiceContent(stem: string, options: ChoiceOptions): string {
  const parts = [
    stem,
    '',
    `A. ${options.A}`,
    `B. ${options.B}`,
    `C. ${options.C}`,
    `D. ${options.D}`,
  ]
  return parts.join('\n')
}
