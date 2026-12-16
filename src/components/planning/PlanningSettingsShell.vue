<script setup lang="ts">
import SettingsNavigation from '@/components/settings/SettingsNavigation.vue'

defineProps<{
  title: string
}>()
</script>

<template>
  <section class="planning-settings-shell">
    <SettingsNavigation :title="title" />

    <slot />
  </section>
</template>

<style scoped>
.planning-settings-shell {
  width: min(var(--page-max-width), 100%);
  margin: 0 auto;
  padding: 12px var(--page-gutter) 56px;
}

</style>
