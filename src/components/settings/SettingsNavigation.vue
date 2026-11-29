<script setup lang="ts">
import { RouterLink } from 'vue-router'

withDefaults(defineProps<{
  title?: string
}>(), {
  title: 'Configuration',
})
</script>

<template>
  <header class="settings-navigation">
    <RouterLink :to="{ name: 'settings-home' }" class="settings-navigation__back">
      <span aria-hidden="true">←</span>
      Configuration
    </RouterLink>
    <h1 class="settings-navigation__title">{{ title }}</h1>
  </header>
</template>

<style scoped>
.settings-navigation {
  display: grid;
  gap: 10px;
  margin-bottom: 22px;
}

.settings-navigation__title {
  margin: 0;
  color: var(--color-text-primary);
  font-size: clamp(2rem, 4vw, 3.25rem);
  font-weight: 760;
  letter-spacing: -0.05em;
  line-height: 0.98;
}

.settings-navigation__back {
  width: fit-content;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  color: var(--color-primary);
  font-size: 0.9rem;
  font-weight: 720;
  text-decoration: none;
}

.settings-navigation__back:hover {
  color: var(--color-primary-dark);
  text-decoration: none;
}

.settings-navigation__back span {
  width: 30px;
  height: 30px;
  display: grid;
  place-items: center;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-full);
  background: var(--color-accent-soft);
}
</style>
