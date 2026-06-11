<script setup>
import { useNotesStore } from '../stores/notes'

const notes = useNotesStore()
</script>

<template>
  <div class="search-bar">
    <span class="ico">🔍</span>
    <input
      v-model="notes.query"
      type="search"
      placeholder="搜索标题与正文…"
      aria-label="搜索笔记"
    />
    <button
      v-if="notes.query"
      class="clear"
      title="清除搜索"
      @click="notes.query = ''"
    >
      ✕
    </button>
  </div>
</template>

<style scoped>
.search-bar {
  position: relative;
  display: flex;
  align-items: center;
}
.ico {
  position: absolute;
  left: 10px;
  font-size: 13px;
  opacity: 0.6;
  pointer-events: none;
}
input {
  padding-left: 30px;
}
.clear {
  position: absolute;
  right: 6px;
  border: none;
  background: transparent;
  padding: 4px 6px;
  color: var(--fg-muted);
}
.clear:hover {
  background: var(--bg-hover);
}
</style>
