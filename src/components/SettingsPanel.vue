<script setup>
import { ref } from 'vue'
import { useNotesStore } from '../stores/notes'
import { useSettingsStore } from '../stores/settings'

const notes = useNotesStore()
const settings = useSettingsStore()
const emit = defineEmits(['close'])

const message = ref('')
const importing = ref(false)

async function onExport() {
  await notes.exportData()
  message.value = '已导出 JSON 文件（并已更新同步基线）。'
}

async function onImportFile(e) {
  const file = e.target.files[0]
  if (!file) return
  importing.value = true
  message.value = ''
  try {
    const s = await notes.importData(file, settings.mergeStrategy)
    message.value = `导入完成：新增 ${s.added}、合并 ${s.merged}（冲突 ${s.conflicts}）、未变 ${s.unchanged}。`
  } catch (err) {
    message.value = `导入失败：${err.message}`
  } finally {
    importing.value = false
    e.target.value = ''
  }
}
</script>

<template>
  <div class="overlay" @click.self="emit('close')">
    <div class="panel" role="dialog" aria-label="设置">
      <header>
        <h2>设置</h2>
        <button class="icon" title="关闭" @click="emit('close')">✕</button>
      </header>

      <section>
        <h3>冲突合并策略</h3>
        <p class="desc">导入数据时，对相同 ID 的笔记采用的合并方式。</p>
        <label class="radio">
          <input
            type="radio"
            value="lww"
            :checked="settings.mergeStrategy === 'lww'"
            @change="settings.setStrategy('lww')"
          />
          <span>
            <strong>Last-Write-Win</strong>
            <small>按更新时间取较新版本，简单可靠。</small>
          </span>
        </label>
        <label class="radio">
          <input
            type="radio"
            value="3way"
            :checked="settings.mergeStrategy === '3way'"
            @change="settings.setStrategy('3way')"
          />
          <span>
            <strong>3-way merge</strong>
            <small>基于共同祖先按行合并，尽量保留双方改动，冲突处标注。</small>
          </span>
        </label>
      </section>

      <section>
        <h3>数据备份</h3>
        <p class="desc">所有数据存储在本设备（IndexedDB），可导出 JSON 备份或在另一设备导入合并。</p>
        <div class="buttons">
          <button class="primary" @click="onExport">⬇ 导出全部</button>
          <label class="import-btn">
            ⬆ 导入合并
            <input
              type="file"
              accept="application/json,.json"
              :disabled="importing"
              @change="onImportFile"
            />
          </label>
        </div>
        <p v-if="message" class="message">{{ message }}</p>
      </section>
    </div>
  </div>
</template>

<style scoped>
.overlay {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.45);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 100;
  padding: 16px;
}
.panel {
  background: var(--bg-elevated);
  border: 1px solid var(--border);
  border-radius: 14px;
  box-shadow: var(--shadow);
  width: 100%;
  max-width: 460px;
  max-height: 90vh;
  overflow-y: auto;
  padding: 18px 20px;
}
header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 8px;
}
h2 {
  margin: 0;
  font-size: 1.2em;
}
section {
  padding: 14px 0;
  border-top: 1px solid var(--border);
}
h3 {
  margin: 0 0 4px;
  font-size: 1em;
}
.desc {
  margin: 0 0 10px;
  font-size: 0.85em;
  color: var(--fg-muted);
}
.radio {
  display: flex;
  gap: 10px;
  align-items: flex-start;
  padding: 8px;
  border: 1px solid var(--border);
  border-radius: 8px;
  margin-bottom: 8px;
  cursor: pointer;
}
.radio input {
  width: auto;
  margin-top: 3px;
}
.radio span {
  display: flex;
  flex-direction: column;
}
.radio small {
  color: var(--fg-muted);
  font-size: 0.82em;
}
.buttons {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
}
.import-btn {
  display: inline-flex;
  align-items: center;
  border: 1px solid var(--border);
  background: var(--bg-elevated);
  border-radius: 8px;
  padding: 7px 12px;
  cursor: pointer;
}
.import-btn:hover {
  background: var(--bg-hover);
}
.import-btn input {
  display: none;
}
.message {
  margin: 12px 0 0;
  font-size: 0.85em;
  color: var(--accent);
  background: var(--bg-active);
  padding: 8px 10px;
  border-radius: 8px;
}
</style>
