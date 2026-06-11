<script setup>
import { ref, watch, onMounted } from 'vue'
import { useNotesStore } from './stores/notes'
import { useSettingsStore } from './stores/settings'
import { parseSharedNote } from './lib/shareTarget'
import SearchBar from './components/SearchBar.vue'
import TagFilter from './components/TagFilter.vue'
import NoteList from './components/NoteList.vue'
import NoteEditor from './components/NoteEditor.vue'
import NotePreview from './components/NotePreview.vue'
import Backlinks from './components/Backlinks.vue'
import SettingsPanel from './components/SettingsPanel.vue'

const notes = useNotesStore()
const settings = useSettingsStore()

const showSettings = ref(false)
const sidebarOpen = ref(false)

onMounted(async () => {
  await settings.load()
  await notes.load()
  // Web Share Target（GET）：分享数据以 URL query 到达，启动时读取并建笔记。
  const shared = parseSharedNote(new URLSearchParams(location.search))
  if (shared) {
    const id = await notes.create(shared)
    notes.select(id)
    history.replaceState(null, '', location.pathname)
  }
})

// 主题应用到 <html> 与 theme-color。
watch(
  () => settings.theme,
  (t) => {
    document.documentElement.setAttribute('data-theme', t)
    const meta = document.querySelector('meta[name="theme-color"]')
    if (meta) meta.setAttribute('content', t === 'dark' ? '#15181e' : '#2563eb')
  },
  { immediate: true }
)

async function newNote() {
  const id = await notes.create({ title: '', content: '', tags: [] })
  notes.select(id)
  sidebarOpen.value = false
}
</script>

<template>
  <div class="app">
    <header class="topbar">
      <button class="icon menu-btn" title="菜单" @click="sidebarOpen = !sidebarOpen">
        ☰
      </button>
      <div class="brand">📝 离线便签</div>
      <SearchBar class="search" />
      <div class="actions">
        <button class="primary" title="新建笔记" @click="newNote">＋ 新建</button>
        <button
          class="icon"
          :title="settings.theme === 'dark' ? '切换浅色' : '切换深色'"
          @click="settings.toggleTheme()"
        >
          {{ settings.theme === 'dark' ? '☀️' : '🌙' }}
        </button>
        <button class="icon" title="设置" @click="showSettings = true">⚙️</button>
      </div>
    </header>

    <div class="body">
      <aside class="sidebar" :class="{ open: sidebarOpen }">
        <TagFilter />
        <NoteList @navigate="sidebarOpen = false" />
      </aside>
      <div
        v-if="sidebarOpen"
        class="scrim"
        @click="sidebarOpen = false"
      ></div>

      <main class="main">
        <template v-if="notes.selected">
          <div class="split">
            <NoteEditor />
            <div class="preview-col">
              <NotePreview />
              <Backlinks />
            </div>
          </div>
        </template>
        <div v-else class="empty">
          <p>从左侧选择一篇笔记，或点击「＋ 新建」开始。</p>
          <p class="hint">
            支持 Markdown、<code>#标签</code>、双向链接
            <code>[[另一篇笔记]]</code>。
          </p>
        </div>
      </main>
    </div>

    <SettingsPanel v-if="showSettings" @close="showSettings = false" />
  </div>
</template>

<style scoped>
.app {
  display: flex;
  flex-direction: column;
  height: 100%;
}

.topbar {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 14px;
  background: var(--bg-elevated);
  border-bottom: 1px solid var(--border);
  flex-shrink: 0;
}
.brand {
  font-weight: 700;
  white-space: nowrap;
}
.search {
  flex: 1;
  max-width: 460px;
}
.actions {
  display: flex;
  gap: 8px;
  margin-left: auto;
}
.menu-btn {
  display: none;
}

.body {
  flex: 1;
  display: flex;
  min-height: 0;
  position: relative;
}

.sidebar {
  width: 300px;
  flex-shrink: 0;
  border-right: 1px solid var(--border);
  background: var(--bg-elevated);
  display: flex;
  flex-direction: column;
  min-height: 0;
  overflow: hidden;
}

.main {
  flex: 1;
  min-width: 0;
  overflow: auto;
  padding: 16px;
}

.split {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px;
  height: 100%;
  min-height: 0;
}
.preview-col {
  min-width: 0;
  overflow: auto;
}

.empty {
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  color: var(--fg-muted);
  gap: 6px;
}
.empty .hint {
  font-size: 0.9em;
}

.scrim {
  display: none;
}

@media (max-width: 860px) {
  .menu-btn {
    display: inline-block;
  }
  .brand {
    display: none;
  }
  .sidebar {
    position: absolute;
    top: 0;
    bottom: 0;
    left: 0;
    z-index: 20;
    box-shadow: var(--shadow);
    transform: translateX(-100%);
    transition: transform 0.2s ease;
  }
  .sidebar.open {
    transform: translateX(0);
  }
  .scrim {
    display: block;
    position: absolute;
    inset: 0;
    background: rgba(0, 0, 0, 0.35);
    z-index: 10;
  }
  .split {
    grid-template-columns: 1fr;
    height: auto;
  }
}

@media (max-width: 520px) {
  .search {
    order: 5;
    flex-basis: 100%;
    max-width: none;
  }
  .topbar {
    flex-wrap: wrap;
  }
}
</style>
