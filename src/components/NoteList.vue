<script setup>
import { useNotesStore } from '../stores/notes'

const notes = useNotesStore()
const emit = defineEmits(['navigate'])

function open(id) {
  notes.select(id)
  emit('navigate')
}

function fmt(ts) {
  if (!ts) return ''
  const d = Date.now() - ts
  const min = 60000
  const hour = 3600000
  const day = 86400000
  if (d < min) return '刚刚'
  if (d < hour) return `${Math.floor(d / min)} 分钟前`
  if (d < day) return `${Math.floor(d / hour)} 小时前`
  if (d < 7 * day) return `${Math.floor(d / day)} 天前`
  return new Date(ts).toLocaleDateString()
}
</script>

<template>
  <div class="note-list">
    <div v-if="!notes.results.length" class="empty-list">
      {{ notes.query || notes.activeTags.length ? '无匹配的笔记' : '还没有笔记，点击「＋ 新建」开始' }}
    </div>
    <button
      v-for="r in notes.results"
      :key="r.note.id"
      class="item"
      :class="{ active: r.note.id === notes.selectedId }"
      @click="open(r.note.id)"
    >
      <div class="title" v-html="r.titleHtml"></div>
      <div class="snippet" v-html="r.snippetHtml"></div>
      <div class="meta">
        <span class="tags">
          <span v-for="t in r.note.tags" :key="t" class="tag">#{{ t }}</span>
        </span>
        <time>{{ fmt(r.note.updatedAt) }}</time>
      </div>
    </button>
  </div>
</template>

<style scoped>
.note-list {
  flex: 1;
  overflow-y: auto;
  padding: 8px;
}
.empty-list {
  padding: 30px 16px;
  text-align: center;
  color: var(--fg-muted);
  font-size: 0.9em;
}
.item {
  display: block;
  width: 100%;
  text-align: left;
  border: 1px solid transparent;
  background: transparent;
  border-radius: 8px;
  padding: 10px 11px;
  margin-bottom: 4px;
}
.item:hover {
  background: var(--bg-hover);
}
.item.active {
  background: var(--bg-active);
  border-color: var(--accent);
}
.title {
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.snippet {
  font-size: 0.85em;
  color: var(--fg-muted);
  margin-top: 3px;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.meta {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  margin-top: 6px;
  font-size: 0.72em;
  color: var(--fg-muted);
}
.tags {
  display: flex;
  gap: 5px;
  overflow: hidden;
  flex-wrap: wrap;
}
.tag {
  color: var(--accent);
}
time {
  white-space: nowrap;
  flex-shrink: 0;
}
</style>
