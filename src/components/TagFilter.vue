<script setup>
import { useNotesStore } from '../stores/notes'

const notes = useNotesStore()
</script>

<template>
  <div v-if="notes.allTags.length" class="tag-filter">
    <div class="header">
      <span>标签筛选</span>
      <button
        v-if="notes.activeTags.length"
        class="link"
        @click="notes.clearTags()"
      >
        清除
      </button>
    </div>
    <div class="tags">
      <button
        v-for="{ tag, count } in notes.allTags"
        :key="tag"
        class="chip"
        :class="{ active: notes.activeTags.includes(tag) }"
        @click="notes.toggleTag(tag)"
      >
        {{ tag }}<span class="count">{{ count }}</span>
      </button>
    </div>
  </div>
</template>

<style scoped>
.tag-filter {
  padding: 10px 12px;
  border-bottom: 1px solid var(--border);
  flex-shrink: 0;
}
.header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 0.8em;
  color: var(--fg-muted);
  margin-bottom: 8px;
}
.link {
  border: none;
  background: none;
  color: var(--accent);
  padding: 0;
  font-size: 0.85em;
}
.tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  max-height: 120px;
  overflow-y: auto;
}
.chip {
  font-size: 0.82em;
  padding: 3px 9px;
  border-radius: 999px;
}
.chip.active {
  background: var(--accent);
  border-color: var(--accent);
  color: var(--accent-fg);
}
.count {
  margin-left: 5px;
  opacity: 0.65;
  font-size: 0.85em;
}
</style>
