<script setup>
import { computed } from 'vue'
import { useNotesStore } from '../stores/notes'

const notes = useNotesStore()

const links = computed(() => notes.backlinksOf(notes.selected))
</script>

<template>
  <div v-if="links.length" class="backlinks">
    <h3>🔗 反向链接（{{ links.length }}）</h3>
    <button
      v-for="n in links"
      :key="n.id"
      class="backlink"
      @click="notes.select(n.id)"
    >
      {{ n.title || '(无标题)' }}
    </button>
  </div>
</template>

<style scoped>
.backlinks {
  margin-top: 14px;
  background: var(--bg-elevated);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 14px 18px;
}
h3 {
  margin: 0 0 10px;
  font-size: 0.95em;
  color: var(--fg-muted);
}
.backlink {
  display: block;
  width: 100%;
  text-align: left;
  margin-bottom: 6px;
  color: var(--accent);
  border-color: var(--border);
}
.backlink:last-child {
  margin-bottom: 0;
}
</style>
