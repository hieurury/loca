export interface AiMarkdownSpan {
  kind: 'text' | 'bold' | 'italic' | 'code'
  text: string
}

export type AiMarkdownBlock =
  | { type: 'heading'; level: 1 | 2 | 3; spans: AiMarkdownSpan[] }
  | { type: 'paragraph'; spans: AiMarkdownSpan[] }
  | { type: 'list'; ordered: boolean; start?: number; items: AiMarkdownSpan[][] }

export function parseInlineMarkdown(line: string): AiMarkdownSpan[] {
  const spans: AiMarkdownSpan[] = []
  const tokenPattern = /(`[^`\n]+`|\*\*[^*\n]+\*\*|\*[^*\n]+\*)/g
  let lastIndex = 0

  for (const match of line.matchAll(tokenPattern)) {
    const idx = match.index ?? 0
    if (idx > lastIndex) {
      spans.push({ kind: 'text', text: line.slice(lastIndex, idx) })
    }
    const token = match[0]
    if (token.startsWith('`') && token.endsWith('`') && token.length >= 2) {
      spans.push({ kind: 'code', text: token.slice(1, -1) })
    } else if (token.startsWith('**') && token.endsWith('**') && token.length >= 4) {
      spans.push({ kind: 'bold', text: token.slice(2, -2) })
    } else if (token.startsWith('*') && token.endsWith('*') && token.length >= 2) {
      spans.push({ kind: 'italic', text: token.slice(1, -1) })
    } else {
      spans.push({ kind: 'text', text: token })
    }
    lastIndex = idx + token.length
  }

  if (lastIndex < line.length) {
    spans.push({ kind: 'text', text: line.slice(lastIndex) })
  }

  if (spans.length === 0) {
    spans.push({ kind: 'text', text: line })
  }

  return spans
}

export function parseAiMarkdown(markdown: string): AiMarkdownBlock[] {
  const raw = String(markdown ?? '').replace(/\r\n/g, '\n')
  if (!raw.trim()) return []

  const lines = raw.split('\n')
  const blocks: AiMarkdownBlock[] = []
  let paragraphLines: string[] = []
  let activeList: { ordered: boolean; start?: number; items: AiMarkdownSpan[][] } | null = null

  const flushParagraph = () => {
    if (paragraphLines.length === 0) return
    const text = paragraphLines.join(' ').replace(/\s+/g, ' ').trim()
    if (text) {
      blocks.push({ type: 'paragraph', spans: parseInlineMarkdown(text) })
    }
    paragraphLines = []
  }

  const flushList = () => {
    if (!activeList) return
    if (activeList.items.length > 0) {
      blocks.push({
        type: 'list',
        ordered: activeList.ordered,
        ...(activeList.ordered && activeList.start !== undefined
          ? { start: activeList.start }
          : {}),
        items: activeList.items,
      })
    }
    activeList = null
  }

  for (const rawLine of lines) {
    const line = rawLine.trim()
    if (!line) {
      flushParagraph()
      flushList()
      continue
    }

    const headingMatch = /^(#{1,3})\s+(.+)$/.exec(line)
    if (headingMatch) {
      flushParagraph()
      flushList()
      const level = Math.min(3, headingMatch[1]!.length) as 1 | 2 | 3
      blocks.push({
        type: 'heading',
        level,
        spans: parseInlineMarkdown(headingMatch[2]!.trim()),
      })
      continue
    }

    const unorderedMatch = /^[-*•]\s+(.+)$/.exec(line)
    if (unorderedMatch) {
      flushParagraph()
      if (!activeList || activeList.ordered) {
        flushList()
        activeList = { ordered: false, items: [] }
      }
      activeList.items.push(parseInlineMarkdown(unorderedMatch[1]!.trim()))
      continue
    }

    const orderedMatch = /^(\d+)[.)]\s+(.+)$/.exec(line)
    if (orderedMatch) {
      flushParagraph()
      const parsedStart = Number.parseInt(orderedMatch[1]!, 10)
      if (!activeList || !activeList.ordered) {
        flushList()
        activeList = {
          ordered: true,
          start: Number.isFinite(parsedStart) && parsedStart >= 1 ? parsedStart : 1,
          items: [],
        }
      }
      activeList.items.push(parseInlineMarkdown(orderedMatch[2]!.trim()))
      continue
    }

    flushList()
    paragraphLines.push(line)
  }

  flushParagraph()
  flushList()
  return blocks
}
