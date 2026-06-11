// 双向链接：解析 [[标题]] 语法，构建标题集合与反向链接。

// 每次新建 RegExp，避免共享带 g 标志的 lastIndex 状态。
function wikilinkRe() {
  return /\[\[([^\]\n]+)\]\]/g
}

// 提取一段文本中引用的所有笔记标题（去重、去首尾空格）。
export function extractLinks(content) {
  const re = wikilinkRe()
  const set = new Set()
  let m
  while ((m = re.exec(content || '')) !== null) {
    const t = m[1].trim()
    if (t) set.add(t)
  }
  return [...set]
}

// 构建现有笔记标题集合，供渲染时判断 [[..]] 链接是否指向已存在的笔记。
export function buildTitleSet(notes) {
  const set = new Set()
  for (const n of notes) {
    const t = (n.title || '').trim()
    if (t) set.add(t)
  }
  return set
}

// 标题 → 笔记 的索引（同名取第一个），用于点击 wikilink 跳转。
export function buildTitleIndex(notes) {
  const map = new Map()
  for (const n of notes) {
    const t = (n.title || '').trim()
    if (t && !map.has(t)) map.set(t, n)
  }
  return map
}

// 找出所有引用了 target 笔记标题的其他笔记（反向链接）。
export function backlinksFor(target, notes) {
  const title = (target.title || '').trim()
  if (!title) return []
  return notes.filter(
    (n) => n.id !== target.id && extractLinks(n.content).includes(title)
  )
}
