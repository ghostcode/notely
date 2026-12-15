<template>
  <div class="titlebar">
    <div class="traffic"><i class="c1"></i><i class="c2"></i><i class="c3"></i></div>
    <div class="title">Notely · 轻记</div>
    <div class="spacer"></div>
    <button class="tb-btn" @click="$emit('toggle-theme')" title="切换深浅色">
      <svg class="ic"><use :href="'#' + themeIcon"/></svg>
    </button>
    <button class="tb-btn" :class="{ on: isTop }" @click="toggleTop" title="窗口置顶">
      <svg class="ic"><use href="#i-pin"/></svg>
    </button>
    <button class="tb-btn" @click="minimize" title="最小化">
      <svg class="ic"><use href="#i-min"/></svg>
    </button>
    <button class="tb-btn" @click="maximize" title="最大化">
      <svg class="ic"><use href="#i-max"/></svg>
    </button>
  </div>
</template>

<script setup>
import { ref } from 'vue'
import { getElectronAPI } from '../utils/platform'

defineProps({ themeIcon: String })
defineEmits(['toggle-theme'])

const isTop = ref(false)
const electron = !!window.electronAPI

async function toggleTop() {
  if (electron) {
    isTop.value = await getElectronAPI().toggleAlwaysOnTop()
  } else {
    isTop.value = !isTop.value
  }
  // 通知父级（用于编辑器置顶同步）
}
function minimize() { if (electron) getElectronAPI().minimize() }
function maximize() { if (electron) getElectronAPI().maximize() }
</script>
