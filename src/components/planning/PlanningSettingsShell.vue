<script setup lang="ts">
defineProps<{
  title: string
}>()
</script>

<template>
  <section class="planning-settings-shell">
    <header class="planning-settings-shell__header">
      <h1>{{ title }}</h1>
    </header>

    <slot />
  </section>
</template>

<style scoped>
.planning-settings-shell {
  width: min(var(--page-max-width), 100%);
  margin: 0 auto;
  padding: 12px var(--page-gutter) 56px;
}

.planning-settings-shell__header {
  max-width: 720px;
  margin-bottom: 28px;
}

.planning-settings-shell__header h1 {
  margin: 0;
  color: var(--color-text-primary);
  font-size: clamp(2.15rem, 5vw, 3.4rem);
  font-weight: 760;
  letter-spacing: -0.05em;
  line-height: 1;
}
</style>
