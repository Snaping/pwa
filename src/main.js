import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import './style.css'
import { registerSW } from 'virtual:pwa-register'

// 自动更新 Service Worker；dev 下 virtual 模块为 no-op，不影响热更新。
registerSW({ immediate: true })

createApp(App).use(createPinia()).mount('#app')
