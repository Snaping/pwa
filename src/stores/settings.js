import { defineStore } from 'pinia'
import { ref } from 'vue'
import { getMeta, setMeta } from '../db/db'

export const useSettingsStore = defineStore('settings', () => {
  const mergeStrategy = ref('lww') // 'lww' | '3way'
  const theme = ref('light') // 'light' | 'dark'

  async function load() {
    const s = await getMeta('settings')
    if (s) {
      if (s.mergeStrategy) mergeStrategy.value = s.mergeStrategy
      if (s.theme) theme.value = s.theme
    } else if (
      window.matchMedia &&
      window.matchMedia('(prefers-color-scheme: dark)').matches
    ) {
      theme.value = 'dark'
    }
  }

  async function persist() {
    await setMeta('settings', {
      mergeStrategy: mergeStrategy.value,
      theme: theme.value
    })
  }

  async function setStrategy(v) {
    mergeStrategy.value = v
    await persist()
  }

  async function toggleTheme() {
    theme.value = theme.value === 'dark' ? 'light' : 'dark'
    await persist()
  }

  return { mergeStrategy, theme, load, setStrategy, toggleTheme }
})
