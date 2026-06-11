// 全文搜索（title + content），结果带高亮的 HTML 片段。
import { escapeHtml, escapeRegExp } from './html'

// 笔记是否命中查询（大小写不敏感）。
export function matchNote(note, query) {
  const q = query.trim().toLowerCase()
  if (!q) return true
  return `${note.title || ''}\n${note.content || ''}`.toLowerCase().includes(q)
}

// 先转义文本（防 XSS），再把匹配片段包裹为 <mark>。
export function highlight(text, query) {
  const esc = escapeHtml(text)
  const term = (query || '').trim()
  if (!term) return esc
  const re = new RegExp(escapeRegExp(escapeHtml(term)), 'gi')
  return esc.replace(re, (m) => `<mark>${m}</mark>`)
}

// 围绕首个匹配位置截取摘要并高亮；无查询时取开头一段。
export function snippet(content, query, radius = 70) {
  const text = content || ''
  const term = (query || '').trim()
  if (!term) {
    const head = text.slice(0, 140)
    return highlight(head + (text.length > 140 ? '…' : ''), '')
  }
  const idx = text.toLowerCase().indexOf(term.toLowerCase())
  if (idx < 0) return highlight(text.slice(0, 140), term)
  const start = Math.max(0, idx - radius)
  const end = Math.min(text.length, idx + term.length + radius)
  let seg = text.slice(start, end)
  if (start > 0) seg = '…' + seg
  if (end < text.length) seg = seg + '…'
  return highlight(seg, term)
}

// 对一组笔记执行搜索，返回命中项及高亮后的标题/摘要。
export function searchNotes(notes, query) {
  return notes
    .filter((n) => matchNote(n, query))
    .map((n) => ({
      note: n,
      titleHtml: highlight(n.title || '(无标题)', query),
      snippetHtml: snippet(n.content, query)
    }))
}
