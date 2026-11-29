<script setup lang="ts">
defineProps<{
  columns?: string
}>()

defineEmits<{
  click: []
}>()
</script>

<template>
  <article class="resource-row" :style="{ gridTemplateColumns: columns }" tabindex="0" @click="$emit('click')" @keydown.enter="$emit('click')">
    <slot />
  </article>
</template>

<style scoped>
.resource-row {
  display: grid;
  gap: 10px;
  align-items: center;
  min-height: 52px;
  padding: 10px 13px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface);
  color: var(--color-text-secondary);
  cursor: pointer;
}

.resource-row:hover,
.resource-row:focus-visible {
  border-color: var(--color-border-hover);
  background: var(--color-accent-softer);
  box-shadow: var(--shadow-sm);
}

.resource-row:focus-visible {
  outline: 2px solid var(--color-focus);
  outline-offset: -2px;
}
</style>
