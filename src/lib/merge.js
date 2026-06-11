// 冲突合并：Last-Write-Win 与基于行级 diff3 的 3-way merge。
// 在导入数据时对相同 id 的笔记进行合并，模拟多设备同步。

// ---- 行级 LCS ----
// 返回 base 与 other 的最长公共子序列对齐：元素为 [baseIndex, otherIndex]。
function lcsPairs(base, other) {
  const n = base.length
  const m = other.length
  const dp = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0))
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i][j] =
        base[i] === other[j]
          ? dp[i + 1][j + 1] + 1
          : Math.max(dp[i + 1][j], dp[i][j + 1])
    }
  }
  const pairs = []
  let i = 0
  let j = 0
  while (i < n && j < m) {
    if (base[i] === other[j]) {
      pairs.push([i, j])
      i++
      j++
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      i++
    } else {
      j++
    }
  }
  return pairs
}

// ---- 文本 3-way 合并 ----
// 计算 X 相对 base 的对齐：被保留的 base 行集合，以及在各 base 行之前 X 新增的行。
// 行替换被表示为「删除该 base 行 + 在其位置插入新行」。
function alignToBase(O, X) {
  const pairs = lcsPairs(O, X)
  const keep = new Set()
  const insertsBefore = new Map()
  let xPrev = 0
  for (const [oi, xi] of pairs) {
    keep.add(oi)
    if (xi > xPrev) insertsBefore.set(oi, X.slice(xPrev, xi))
    xPrev = xi + 1
  }
  if (xPrev < X.length) insertsBefore.set(O.length, X.slice(xPrev))
  return { keep, insertsBefore }
}

// 以 base 为共同祖先合并 a / b：落在不同位置的改动自动合并，
// 同一位置双方插入不同内容则标注冲突。
export function threeWayText(baseStr, aStr, bStr) {
  const O = baseStr.split('\n')
  const A = aStr.split('\n')
  const B = bStr.split('\n')
  const a = alignToBase(O, A)
  const b = alignToBase(O, B)

  const out = []
  let conflict = false

  for (let oi = 0; oi <= O.length; oi++) {
    const ai = a.insertsBefore.get(oi) || []
    const bi = b.insertsBefore.get(oi) || []
    if (ai.length || bi.length) {
      if (ai.join('\n') === bi.join('\n')) {
        out.push(...ai) // 双方插入相同
      } else if (!ai.length) {
        out.push(...bi) // 仅 b 插入
      } else if (!bi.length) {
        out.push(...ai) // 仅 a 插入
      } else {
        conflict = true
        out.push('<<<<<<< 本地', ...ai, '=======', ...bi, '>>>>>>> 导入')
      }
    }
    if (oi < O.length) {
      // 仅当双方都保留该 base 行时输出；任一方删除/替换则不输出原行。
      if (a.keep.has(oi) && b.keep.has(oi)) out.push(O[oi])
    }
  }

  return { text: out.join('\n'), conflict }
}

// ---- 标签 3-way 合并 ----
// 从 base 出发：并入任一方的新增，移除任一方的删除。
export function mergeTags(base = [], a = [], b = []) {
  const bs = new Set(base)
  const as = new Set(a)
  const bbs = new Set(b)
  const added = [...a, ...b].filter((t) => !bs.has(t))
  const removed = new Set(base.filter((t) => !as.has(t) || !bbs.has(t)))
  return [...new Set([...base, ...added])].filter((t) => !removed.has(t))
}

// ---- 单条笔记合并 ----
function newer(x, y) {
  if ((x.updatedAt || 0) !== (y.updatedAt || 0)) {
    return (x.updatedAt || 0) > (y.updatedAt || 0) ? x : y
  }
  return (x.rev || 0) >= (y.rev || 0) ? x : y
}

export function lww(local, incoming) {
  const win = newer(local, incoming)
  return {
    ...win,
    rev: Math.max(local.rev || 0, incoming.rev || 0),
    updatedAt: Math.max(local.updatedAt || 0, incoming.updatedAt || 0)
  }
}

function threeFieldTitle(base, a, b, local, incoming) {
  if (a === b) return a
  if (a === base) return b
  if (b === base) return a
  return newer(local, incoming).title // 标题冲突退 LWW
}

export function threeWayNote(local, incoming) {
  const base = local.base || incoming.base || null
  // 无共同祖先，或涉及删除墓碑 → 退化为 LWW（删除语义更直接）。
  if (!base || local.deleted || incoming.deleted) return lww(local, incoming)

  const title = threeFieldTitle(
    base.title || '',
    local.title || '',
    incoming.title || '',
    local,
    incoming
  )
  const contentRes = threeWayText(
    base.content || '',
    local.content || '',
    incoming.content || ''
  )
  const tags = mergeTags(base.tags, local.tags, incoming.tags)

  return {
    ...local,
    title,
    content: contentRes.text,
    tags,
    updatedAt: Math.max(local.updatedAt || 0, incoming.updatedAt || 0),
    rev: Math.max(local.rev || 0, incoming.rev || 0) + 1,
    hasConflict: contentRes.conflict,
    base: undefined // 合并后基线失效，待下次导出重建
  }
}

// ---- 导入合并入口 ----
function normalizeNote(n) {
  const out = {
    id: n.id,
    title: n.title || '',
    content: n.content || '',
    tags: Array.isArray(n.tags) ? n.tags : [],
    createdAt: n.createdAt || Date.now(),
    updatedAt: n.updatedAt || Date.now(),
    rev: n.rev || 0,
    deleted: !!n.deleted
  }
  if (n.base) out.base = n.base
  return out
}

function sameContent(a, b) {
  return (
    a.title === b.title &&
    a.content === b.content &&
    !!a.deleted === !!b.deleted &&
    JSON.stringify(a.tags || []) === JSON.stringify(b.tags || [])
  )
}

// localNotes / incomingNotes：完整笔记数组（含墓碑）。strategy: 'lww' | '3way'。
export function mergeImport(localNotes, incomingNotes, strategy) {
  const localMap = new Map(localNotes.map((n) => [n.id, n]))
  const result = new Map(localNotes.map((n) => [n.id, n]))
  const stats = { added: 0, merged: 0, conflicts: 0, unchanged: 0 }

  for (const raw of incomingNotes) {
    const inc = normalizeNote(raw)
    const loc = localMap.get(inc.id)
    if (!loc) {
      result.set(inc.id, inc)
      stats.added++
      continue
    }
    if (sameContent(loc, inc)) {
      stats.unchanged++
      continue
    }
    const m = strategy === '3way' ? threeWayNote(loc, inc) : lww(loc, inc)
    if (m.hasConflict) stats.conflicts++
    result.set(inc.id, m)
    stats.merged++
  }

  return { merged: [...result.values()], stats }
}
