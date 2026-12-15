import { createApp } from 'vue'
import App from './App.vue'
import './assets/css/main.css'

// Electron 环境下窗口即应用本体：去掉原型模拟窗口的外边距与圆角外框
if (typeof window !== 'undefined' && window.electronAPI) {
  document.documentElement.classList.add('is-electron')
}

createApp(App).mount('#app')
