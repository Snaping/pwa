<script setup>
import { ref, computed, watch } from 'vue'
import { useNotesStore } from '../stores/notes'

const notes = useNotesStore()
const note = computed(() => notes.selected)

const title = ref('')
const content = ref('')
const tagInput = ref('')

function debounce(fn, wait) {
  let t
  return (...args) => {
    clearTimeout(t)
    t = setTimeout(() => fn(...args), wait)
  }
}

// 切换笔记时：先保存上一篇未提交的改动，再同步本地编辑态。
watch(
  note,
  (n, old) => {
    if (old && (title.value !== old.title || content.value !== old.content)) {
      notes.update(old.id, { title: title.value, content: content.value })
    }
    if (n) {
      title.value = n.title
      content.value = n.content
    }
  },
  { immediate: true }
)

const commit = debounce(() => {
  const n = note.value
  if (n && (n.title !== title.value || n.content !== content.value)) {
    notes.update(n.id, { title: title.value, content: content.value })
  }
}, 400)

watch([title, content], commit)

function addTag() {
  const t = tagInput.value.trim()
  const n = note.value
  if (t && n && !(n.tags || []).includes(t)) {
    notes.update(n.id, { tags: [...(n.tags || []), t] })
  }
  tagInput.value = ''
}

function removeTag(t) {
  const n = note.value
  if (n) notes.update(n.id, { tags: (n.tags || []).filter((x) => x !== t) })
}

function del() {
  const n = note.value
  if (n && confirm('确定删除这篇笔记？')) notes.remove(n.id)
}
</script>

<template>
  <div class="note-editor">
    <input
      v-model="title"
      class="title-input"
      type="text"
      placeholder="标题"
      aria-label="笔记标题"
    />

    <div class="tags-row">
      <span v-for="t in note?.tags || []" :key="t" class="tag-chip">
        #{{ t }}
        <button class="x" title="移除标签" @click="removeTag(t)">✕</button>
      </span>
      <input
        v-model="tagInput"
        class="tag-input"
        type="text"
        placeholder="加标签后回车"
        aria-label="添加标签"
        @keydown.enter.prevent="addTag"
      />
    </div>

    <textarea
      v-model="content"
      class="content-input"
      placeholder="支持 Markdown：# 标题、**粗体**、- 列表、`代码`、[[双向链接]] …"
      aria-label="笔记正文"
    ></textarea>

    <div class="footer">
      <span class="count">{{ content.length }} 字</span>
      <button class="danger" @click="del">🗑 删除</button>
    </div>
  </div>
</template>

<style scoped>
.note-editor {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  background: var(--bg-elevated);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 14px;
  gap: 10px;
}
.title-input {
  font-size: 1.25em;
  font-weight: 600;
  border: none;
  border-bottom: 1px solid var(--border);
  border-radius: 0;
  padding: 4px 2px;
}
.title-input:focus {
  outline: none;
  border-bottom-color: var(--accent);
}
.tags-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
}
.tag-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  background: var(--bg-active);
  color: var(--accent);
  border-radius: 999px;
  padding: 2px 4px 2px 9px;
  font-size: 0.82em;
}
.tag-chip .x {
  border: none;
  background: transparent;
  color: inherit;
  padding: 0 3px;
  font-size: 0.9em;
  line-height: 1;
}
.tag-chip .x:hover {
  color: var(--danger);
}
.tag-input {
  width: auto;
  flex: 1;
  min-width: 120px;
  border: none;
  padding: 4px 6px;
  font-size: 0.85em;
}
.tag-input:focus {
  outline: none;
}
.content-input {
  flex: 1;
  min-height: 200px;
  resize: none;
  font-family: 'SFMono-Regular', Consolas, 'Liberation Mono', monospace;
  font-size: 0.92em;
  line-height: 1.6;
}
.footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 0.8em;
  color: var(--fg-muted);
}
</style>
