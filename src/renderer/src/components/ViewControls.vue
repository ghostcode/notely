<template>
  <div class="toolbar">
    <div class="heading">
      <h1>{{ title }}</h1>
      <p>{{ subtitle }}</p>
    </div>
    <div class="spacer"></div>
    <div class="seg">
      <button :class="{ active: layout === 'grid' }" @click="$emit('change-layout', 'grid')" title="网格视图">
        <svg class="ic"><use href="#i-grid"/></svg>
      </button>
      <button :class="{ active: layout === 'list' }" @click="$emit('change-layout', 'list')" title="列表视图">
        <svg class="ic"><use href="#i-list"/></svg>
      </button>
    </div>
    <div class="sort-wrap">
      <button class="sort-btn" @click.stop="menuOpen = !menuOpen">
        <svg class="ic"><use href="#i-sort"/></svg>
        <span>{{ sortLabel }}</span>
        <svg class="ic" style="width:12px"><use href="#i-chev"/></svg>
      </button>
      <div class="sort-menu" :class="{ open: menuOpen }">
        <button v-for="o in options" :key="o.value" :class="{ active: sort === o.value }" @click="choose(o.value)">
          {{ o.label }}
          <svg class="ic tick" style="width:14px"><use href="#i-check"/></svg>
        </button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue'

const props = defineProps({ title: String, subtitle: String, layout: String, sort: String })
const emit = defineEmits(['change-layout', 'change-sort'])

const menuOpen = ref(false)
const options = [
  { value: 'updatedAt', label: '最近修改' },
  { value: 'createdAt', label: '创建时间' },
  { value: 'title', label: '标题 A–Z' }
]
const sortLabel = computed(() => (options.find(o => o.value === props.sort) || options[0]).label)
function choose(v) { emit('change-sort', v); menuOpen.value = false }
function closeMenu() { menuOpen.value = false }
onMounted(() => document.addEventListener('click', closeMenu))
onUnmounted(() => document.removeEventListener('click', closeMenu))
</script>
