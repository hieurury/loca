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

export type AiRenderedFlowItem<TRef = unknown> =
  | { kind: 'block'; block: AiMarkdownBlock }
  | { kind: 'entity'; ref: TRef }

function normalizeForEntityMatch(text: string): string {
  return text.toLocaleLowerCase('vi').replace(/\s+/g, ' ').trim()
}

function spansToMatchText(spans: AiMarkdownSpan[]): string {
  return normalizeForEntityMatch(spans.map((s) => s.text).join(''))
}

function blockToMatchText(block: AiMarkdownBlock): string {
  if (block.type === 'list') {
    return normalizeForEntityMatch(
      block.items.map((item) => item.map((s) => s.text).join('')).join(' '),
    )
  }
  return spansToMatchText(block.spans)
}

function findUnembeddedRefsInText<TRef extends { id: string; name: string }>(
  normalizedText: string,
  sortedRefs: TRef[],
  embeddedIds: Set<string>,
): TRef[] {
  if (!normalizedText) return []
  const matched: TRef[] = []
  for (const ref of sortedRefs) {
    if (embeddedIds.has(ref.id)) continue
    const normalizedName = normalizeForEntityMatch(ref.name)
    if (normalizedName.length < 2) continue
    if (normalizedText.includes(normalizedName)) {
      matched.push(ref)
    }
  }
  return matched
}

function isNegativeExclusionNote(block: AiMarkdownBlock, normalizedText: string): boolean {
  if (block.type !== 'paragraph') return false
  return /(?:không bán|không phục vụ|không chuyên|không liên quan|chuyên về .{2,40},?\s*không)/i.test(
    normalizedText,
  )
}

const EXCLUSION_PREFIX_RE =
  /(?:^|[\s,.;:(])(?:ngoài|ngoại trừ|trừ|loại trừ|bỏ qua|không tính|không bao gồm|không lấy|thay vì|khác với|khác)\s+$/i

function isExcludedMentionInText(normalizedText: string, normalizedName: string): boolean {
  const idx = normalizedText.indexOf(normalizedName)
  if (idx < 0) return false
  const prefix = normalizedText.slice(Math.max(0, idx - 24), idx)
  return EXCLUSION_PREFIX_RE.test(prefix)
}

/**
 * Interleaves parsed markdown blocks with interactive entity cards right where
 * each entity is introduced, so the user never sees a duplicated list at the bottom.
 * Entities only mentioned in exclusion/negative clauses ("Ngoài X...", "không bán...")
 * are suppressed from both inline cards and the bottom list.
 */
export function interleaveMarkdownWithEntities<
  TRef extends { id: string; name: string },
>(
  blocks: AiMarkdownBlock[],
  refs: TRef[],
): {
  items: AiRenderedFlowItem<TRef>[]
  embeddedIds: Set<string>
  suppressedIds: Set<string>
} {
  const embeddedIds = new Set<string>()
  const suppressedIds = new Set<string>()
  if (!refs.length || !blocks.length) {
    return {
      items: blocks.map((block) => ({ kind: 'block', block })),
      embeddedIds,
      suppressedIds,
    }
  }

  // Match longer entity names first to prevent substring shadowing
  const sortedRefs = [...refs].sort(
    (a, b) => b.name.trim().length - a.name.trim().length,
  )
  const items: AiRenderedFlowItem<TRef>[] = []

  for (let i = 0; i < blocks.length; i += 1) {
    const block = blocks[i]!

    // Multi-item list: split item-by-item if individual items introduce entities
    if (block.type === 'list' && block.items.length > 1) {
      const anyItemMatches = block.items.some((itemSpans) => {
        const txt = spansToMatchText(itemSpans)
        return findUnembeddedRefsInText(txt, sortedRefs, embeddedIds).some(
          (r) => !isExcludedMentionInText(txt, normalizeForEntityMatch(r.name)),
        )
      })
      if (anyItemMatches) {
        const baseStart = block.ordered ? (block.start ?? 1) : 1
        for (let idx = 0; idx < block.items.length; idx += 1) {
          const itemSpans = block.items[idx]!
          const singleBlock: AiMarkdownBlock = {
            type: 'list',
            ordered: block.ordered,
            ...(block.ordered ? { start: baseStart + idx } : {}),
            items: [itemSpans],
          }
          items.push({ kind: 'block', block: singleBlock })
          const itemText = spansToMatchText(itemSpans)
          const rawMatched = findUnembeddedRefsInText(
            itemText,
            sortedRefs,
            embeddedIds,
          )
          for (const ref of rawMatched) {
            if (isExcludedMentionInText(itemText, normalizeForEntityMatch(ref.name))) {
              suppressedIds.add(ref.id)
              continue
            }
            embeddedIds.add(ref.id)
            suppressedIds.add(ref.id)
            items.push({ kind: 'entity', ref })
          }
        }
        continue
      }
    }

    const blockText = blockToMatchText(block)
    const rawMatched = findUnembeddedRefsInText(blockText, sortedRefs, embeddedIds)
    const isNegativeBlock = isNegativeExclusionNote(block, blockText)
    const matched: TRef[] = []
    for (const ref of rawMatched) {
      if (
        isNegativeBlock ||
        isExcludedMentionInText(blockText, normalizeForEntityMatch(ref.name))
      ) {
        suppressedIds.add(ref.id)
        continue
      }
      matched.push(ref)
    }

    items.push({ kind: 'block', block })

    if (matched.length > 0) {
      for (const ref of matched) {
        embeddedIds.add(ref.id)
        suppressedIds.add(ref.id)
      }
      // If the immediately following block is an unordered detail bullet list describing
      // this entity (and does NOT introduce another new entity), keep those bullets above the card
      const nextBlock = blocks[i + 1]
      if (nextBlock && nextBlock.type === 'list' && !nextBlock.ordered) {
        const nextText = blockToMatchText(nextBlock)
        const nextMentionsOther = findUnembeddedRefsInText(
          nextText,
          sortedRefs,
          embeddedIds,
        ).some((r) => !isExcludedMentionInText(nextText, normalizeForEntityMatch(r.name)))
        if (!nextMentionsOther) {
          items.push({ kind: 'block', block: nextBlock })
          i += 1
        }
      }
      for (const ref of matched) {
        items.push({ kind: 'entity', ref })
      }
    }
  }

  return { items, embeddedIds, suppressedIds }
}
