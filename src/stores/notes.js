import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import {
  getAllNotes,
  putNote,
  putNotes
} from '../db/db'
import { uuid } from '../lib/uuid'
import { searchNotes } from '../lib/search'
import { buildTitleSet, buildTitleIndex, backlinksFor } from '../lib/backlinks'
import { mergeImport } from '../lib/merge'
import { buildExport, triggerDownload, readImportFile } from '../lib/exportImport'
import { useSettingsStore } from './settings'

function normalizeTags(arr) {
  return [...new Set((arr || []).map((t) => String(t).trim()).filter(Boolean))]
}

export const useNotesStore = defineStore('notes', () => {
  const _all = ref([]) // 全部笔记（含软删除墓碑）
  const selectedId = ref(null)
  const query = ref('')
  const activeTags = ref([])

  // ---- 派生 ----
  const visibleNotes = computed(() =>
    _all.value
      .filter((n) => !n.deleted)
      .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
  )

  const allTags = computed(() => {
    const counts = new Map()
    for (const n of visibleNotes.value) {
      for (const t of n.tags || []) counts.set(t, (counts.get(t) || 0) + 1)
    }
    return [...counts.entries()]
      .map(([tag, count]) => ({ tag, count }))
      .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag))
  })

  const filteredNotes = computed(() => {
    let list = visibleNotes.value
    if (activeTags.value.length) {
      list = list.filter((n) =>
        activeTags.value.every((t) => (n.tags || []).includes(t))
      )
    }
    return list
  })

  // 搜索结果（带高亮 HTML），供列表渲染。
  const results = computed(() => searchNotes(filteredNotes.value, query.value))

  const selected = computed(() => {
    const n = _all.value.find((x) => x.id === selectedId.value)
    return n && !n.deleted ? n : null
  })

  const titleSet = computed(() => buildTitleSet(visibleNotes.value))
  const titleIndex = computed(() => buildTitleIndex(visibleNotes.value))

  function backlinksOf(note) {
    return note ? backlinksFor(note, visibleNotes.value) : []
  }

  // ---- 操作 ----
  async function load() {
    _all.value = await getAllNotes()
  }

  async function create(partial = {}) {
    const now = Date.now()
    const note = {
      id: uuid(),
      title: (partial.title || '').trim(),
      content: partial.content || '',
      tags: normalizeTags(partial.tags),
      createdAt: now,
      updatedAt: now,
      rev: 1,
      deleted: false
    }
    _all.value.push(note)
    await putNote(note)
    return note.id
  }

  async function update(id, patch) {
    const n = _all.value.find((x) => x.id === id)
    if (!n) return
    const next = { ...patch }
    if ('tags' in next) next.tags = normalizeTags(next.tags)
    Object.assign(n, next, { updatedAt: Date.now(), rev: (n.rev || 0) + 1 })
    await putNote(n)
  }

  async function remove(id) {
    const n = _all.value.find((x) => x.id === id)
    if (!n) return
    n.deleted = true
    n.updatedAt = Date.now()
    n.rev = (n.rev || 0) + 1
    await putNote(n)
    if (selectedId.value === id) selectedId.value = null
  }

  function select(id) {
    selectedId.value = id
  }

  function toggleTag(tag) {
    const i = activeTags.value.indexOf(tag)
    if (i >= 0) activeTags.value.splice(i, 1)
    else activeTags.value.push(tag)
  }

  function clearTags() {
    activeTags.value = []
  }

  // 点击 [[双向链接]]：存在则跳转，不存在则新建同名笔记并跳转。
  async function openByTitle(title) {
    const t = (title || '').trim()
    if (!t) return
    const idx = titleIndex.value
    if (idx.has(t)) {
      select(idx.get(t).id)
      return
    }
    const id = await create({ title: t })
    select(id)
  }

  async function exportData() {
    const settings = useSettingsStore()
    // 用当前内容刷新每条笔记的同步基线 base，供下次 3-way merge。
    for (const n of _all.value) {
      n.base = {
        title: n.title,
        content: n.content,
        tags: [...(n.tags || [])]
      }
    }
    await putNotes(_all.value)
    const data = buildExport(JSON.parse(JSON.stringify(_all.value)), {
      mergeStrategy: settings.mergeStrategy,
      theme: settings.theme
    })
    triggerDownload(data)
  }

  async function importData(file, strategy) {
    const data = await readImportFile(file)
    const { merged, stats } = mergeImport(_all.value, data.notes, strategy)
    _all.value = merged
    await putNotes(merged)
    if (selectedId.value && !_all.value.find((n) => n.id === selectedId.value)) {
      selectedId.value = null
    }
    return stats
  }

  return {
    // state
    selectedId,
    query,
    activeTags,
    // getters
    visibleNotes,
    allTags,
    filteredNotes,
    results,
    selected,
    titleSet,
    titleIndex,
    // actions
    backlinksOf,
    load,
    create,
    update,
    remove,
    select,
    toggleTag,
    clearTags,
    openByTitle,
    exportData,
    importData
  }
})
