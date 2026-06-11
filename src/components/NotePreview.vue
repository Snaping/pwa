<script setup>
import { computed } from 'vue'
import { useNotesStore } from '../stores/notes'
import { render } from '../lib/markdown'

const notes = useNotesStore()

const html = computed(() =>
  render(notes.selected?.content || '', { titleSet: notes.titleSet })
)

// 委托处理 [[双向链接]] 点击：跳转或新建同名笔记。
function onClick(e) {
  const a = e.target.closest('a.wikilink')
  if (a) {
    e.preventDefault()
    notes.openByTitle(a.dataset.wikilink)
  }
}
</script>

<template>
  <div class="note-preview">
    <h1 class="preview-title">{{ notes.selected?.title || '(无标题)' }}</h1>
    <div
      v-if="html"
      class="md-body"
      @click="onClick"
      v-html="html"
    ></div>
    <p v-else class="placeholder">预览将显示在这里。开始在左侧输入吧。</p>
  </div>
</template>

<style scoped>
.note-preview {
  background: var(--bg-elevated);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 18px 20px;
}
.preview-title {
  margin: 0 0 12px;
  font-size: 1.4em;
  word-break: break-word;
}
.placeholder {
  color: var(--fg-muted);
  font-style: italic;
}
</style>
