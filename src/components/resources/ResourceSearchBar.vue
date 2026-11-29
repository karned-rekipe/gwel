<script setup lang="ts">
defineProps<{
  modelValue: string
  placeholder: string
}>()

defineEmits<{
  'update:modelValue': [value: string]
}>()
</script>

<template>
  <div class="resource-search">
    <input
      :value="modelValue"
      class="resource-search__input"
      type="search"
      :placeholder="placeholder"
      :aria-label="placeholder"
      @input="$emit('update:modelValue', ($event.target as HTMLInputElement).value)"
    />
    <slot />
  </div>
</template>

<style scoped>
.resource-search {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 10px;
  align-items: center;
}

.resource-search__input {
  min-height: 44px;
  width: 100%;
  padding: 8px 11px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: color-mix(in srgb, var(--color-surface) 96%, var(--color-accent-soft));
  color: var(--color-text-primary);
  font: inherit;
  outline: none;
}

.resource-search__input:focus {
  border-color: var(--color-primary);
  background: var(--color-surface);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--color-primary) 15%, transparent);
}
</style>
