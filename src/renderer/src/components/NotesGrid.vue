<template>
  <div class="grid">
    <NoteCard
      v-for="(note, i) in notes" :key="note.id"
      :note="note" :index="i"
      @open="$emit('open', $event)"
      @pin="$emit('pin', $event)"
      @delete="$emit('delete', $event)"
    />
  </div>
</template>

<script setup>
import NoteCard from './NoteCard.vue'
defineProps({ notes: Array })
defineEmits(['open', 'pin', 'delete'])
</script>
