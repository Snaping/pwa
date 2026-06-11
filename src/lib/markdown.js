// 简易 Markdown 渲染器：先整体转义防 XSS，再注入安全标签。
// 支持：标题(#/##/###)、**粗体**、*斜体*、`行内代码`、```代码块```、
// 无序/有序列表、> 引用、--- 分割线、[文本](链接)、[[双向链接]]。
import { escapeHtml } from './html'

function safeUrl(url) {
  return /^(https?:\/\/|mailto:|\/|\.\/|#)/i.test(url) ? url : null
}

// 行内语法（作用于已转义文本）。占位符内不含特殊字符，不会被误伤。
function inline(s) {
  return s
    .replace(/\*\*([^*]+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*\n]+?)\*/g, '<em>$1</em>')
    .replace(/\[([^\]]+?)\]\(([^)\s]+?)\)/g, (m, text, url) => {
      const safe = safeUrl(url)
      return safe
        ? `<a href="${safe}" target="_blank" rel="noopener noreferrer">${text}</a>`
        : m
    })
}

export function render(md, options = {}) {
  const titleSet = options.titleSet || new Set()
  let src = String(md || '')

  // 1) 抽取需保护的片段为占位符，避免被后续转义/行内规则破坏。
  const codeBlocks = []
  src = src.replace(/```[^\n]*\n([\s\S]*?)```/g, (_, code) => {
    codeBlocks.push(code.replace(/\n$/, ''))
    return `\u0000CB${codeBlocks.length - 1}\u0000`
  })
  const inlineCodes = []
  src = src.replace(/`([^`\n]+)`/g, (_, c) => {
    inlineCodes.push(c)
    return `\u0000IC${inlineCodes.length - 1}\u0000`
  })
  const wikis = []
  src = src.replace(/\[\[([^\]\n]+)\]\]/g, (_, t) => {
    wikis.push(t.trim())
    return `\u0000WK${wikis.length - 1}\u0000`
  })

  // 2) 整体转义。
  src = escapeHtml(src)

  // 3) 块级解析。
  const lines = src.split('\n')
  const blocks = []
  let para = []
  let list = []
  let listType = 'ul'
  let quote = []

  const flushPara = () => {
    if (para.length) {
      blocks.push(`<p>${inline(para.join('\n')).replace(/\n/g, '<br>')}</p>`)
      para = []
    }
  }
  const flushList = () => {
    if (list.length) {
      const items = list.map((i) => `<li>${inline(i)}</li>`).join('')
      blocks.push(`<${listType}>${items}</${listType}>`)
      list = []
    }
  }
  const flushQuote = () => {
    if (quote.length) {
      blocks.push(
        `<blockquote>${inline(quote.join('\n')).replace(/\n/g, '<br>')}</blockquote>`
      )
      quote = []
    }
  }
  const flushAll = () => {
    flushPara()
    flushList()
    flushQuote()
  }

  for (const line of lines) {
    const t = line.trim()
    let m
    if (/^\u0000CB\d+\u0000$/.test(t)) {
      flushAll()
      blocks.push(t) // 代码块占位，稍后还原为块级 <pre>
    } else if ((m = t.match(/^(#{1,3})\s+(.*)$/))) {
      flushAll()
      const level = m[1].length
      blocks.push(`<h${level}>${inline(m[2])}</h${level}>`)
    } else if (/^(-{3,}|_{3,}|\*{3,})$/.test(t)) {
      flushAll()
      blocks.push('<hr>')
    } else if ((m = t.match(/^>\s?(.*)$/))) {
      flushPara()
      flushList()
      quote.push(m[1])
    } else if ((m = t.match(/^[-*+]\s+(.*)$/))) {
      flushPara()
      flushQuote()
      if (list.length && listType !== 'ul') flushList()
      listType = 'ul'
      list.push(m[1])
    } else if ((m = t.match(/^\d+\.\s+(.*)$/))) {
      flushPara()
      flushQuote()
      if (list.length && listType !== 'ol') flushList()
      listType = 'ol'
      list.push(m[1])
    } else if (t === '') {
      flushAll()
    } else {
      flushList()
      flushQuote()
      para.push(line)
    }
  }
  flushAll()

  let html = blocks.join('\n')

  // 4) 还原占位符（内容均经转义，安全）。
  html = html.replace(
    /\u0000IC(\d+)\u0000/g,
    (_, i) => `<code>${escapeHtml(inlineCodes[i])}</code>`
  )
  html = html.replace(/\u0000WK(\d+)\u0000/g, (_, i) => {
    const title = wikis[i]
    const exists = titleSet.has(title)
    const cls = exists ? 'wikilink' : 'wikilink missing'
    const safe = escapeHtml(title)
    return `<a class="${cls}" href="#" data-wikilink="${safe}">${safe}</a>`
  })
  html = html.replace(
    /\u0000CB(\d+)\u0000/g,
    (_, i) => `<pre><code>${escapeHtml(codeBlocks[i])}</code></pre>`
  )

  return html
}
