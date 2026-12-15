export type NoteBlock
  = | { kind: 'h2' | 'h3' | 'p' | 'blockquote' | 'ul', lines: string[][] }
    | { kind: 'table', headers: string[], rows: string[][] }
    | { kind: 'comparison', label: string, url: string }

const heading = /^(#{2,3}) (.+)$/u
const link = /^\[([^[\]]+)\]\(([^()\s]+)\)$/u
const unsupported = /[<>[\]\\`*_~|]|^(?:[-+>#!\s]|\d+[.)]\s)/u
const bareProtocol = /(?:https?|javascript|data|vbscript|file):/iu
const finalNewline = /\n$/u
const installerNames = /Glassmorphism-Plus-release-[^\s*]+\.zip/gu
const plainBullet = /^- /u
const columnSeparator = /^-{3,}$/u
const invalidBytes = /[\uFEFF\uFFFD]/u

function inline(text: string) {
  const parts = text.split('**')
  if (parts.length % 2 !== 1 || !text.trim() || parts.some((part, i) =>
    (i % 2 && !part.trim()) || unsupported.test(part.trimStart()) || bareProtocol.test(part))) {
    throw new Error('Unsupported release notes syntax')
  }
  return parts
}

// Support only pipe-delimited tables with plain-text cells. Reject broken
// rows instead of silently padding, dropping cells or rendering raw Markdown.
function parseTable(lines: string[]): NoteBlock {
  const [headers, divider, ...rows] = lines.map((line) => {
    if (!line.endsWith('|'))
      throw new Error('Unclosed release notes table row')
    return line.slice(1, -1).split('|').map(cell => cell.trim())
  })
  if (!headers || headers.length < 2 || divider?.length !== headers.length
    || !divider.every(cell => columnSeparator.test(cell)) || !rows.length) {
    throw new Error('Invalid release notes table structure')
  }
  for (const row of [headers, ...rows]) {
    if (row.length !== headers.length || row.some(cell => inline(cell).length !== 1))
      throw new Error('Invalid release notes table cells')
  }
  return { kind: 'table', headers, rows }
}

// Only this small Markdown subset is supported. Render tokens with Vue
// interpolation, never HTML. The comparison URL is selectable plain text.
export function parseNotes(raw: string, version: string, previous: string): NoteBlock[] {
  const body = raw.replaceAll('\r\n', '\n').replaceAll('\r', '\n').replace(finalNewline, '')
  const comparison = `https://github.com/VoyagerProbe/Glassmorphism-Plus/compare/v${previous}...v${version}`
  const installer = `Glassmorphism-Plus-release-${version}.zip`
  if (invalidBytes.test(body) || !body.startsWith('## ') || !body.includes(`Glassmorphism Plus v${version} `)
    || !body.includes(installer) || body.match(installerNames)?.some(name => name !== installer)) {
    throw new Error('Missing or mismatched release notes, version or installer')
  }

  const blocks: NoteBlock[] = []
  const lines = body.split('\n')
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    if (!line)
      continue
    if (line.startsWith('|')) {
      const start = i
      while (lines[i + 1]?.startsWith('|'))
        i++
      blocks.push(parseTable(lines.slice(start, i + 1)))
      continue
    }
    const title = heading.exec(line)
    const match = link.exec(line)
    if (title) {
      blocks.push({ kind: title[1] === '##' ? 'h2' : 'h3', lines: [inline(title[2]!)] })
    }
    else if (plainBullet.test(line)) {
      const last = blocks.at(-1)
      const parts = inline(line.slice(2))
      if (last?.kind === 'ul')
        last.lines.push(parts)
      else
        blocks.push({ kind: 'ul', lines: [parts] })
    }
    else if (line.startsWith('> ')) {
      blocks.push({ kind: 'blockquote', lines: [inline(line.slice(2))] })
    }
    else if (match && match[2] === comparison && match[1] === '完整变更记录') {
      blocks.push({ kind: 'comparison', label: match[1], url: comparison })
    }
    else {
      if (line !== line.trim())
        throw new Error('Unsupported release notes whitespace')
      blocks.push({ kind: 'p', lines: [inline(line)] })
    }
  }
  if (blocks.filter(block => block.kind === 'comparison').length !== 1 || blocks.at(-1)?.kind !== 'comparison')
    throw new Error('Expected one final version comparison')
  return blocks
}
