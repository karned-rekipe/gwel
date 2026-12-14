<script setup lang="ts">
import { RouterLink } from 'vue-router'
import PreparationTaskSummary from '@/components/planning/PreparationTaskSummary.vue'
import type { PreparationTaskPlacement } from '@/components/planning/preparationTaskPlacement'

defineProps<{
  placements: PreparationTaskPlacement[]
}>()
</script>

<template>
  <section class="meal-preparations" aria-label="Préparations à prévoir">
    <article
      v-for="placement in placements"
      :key="placement.task.uuid"
      class="meal-preparations__task"
      :class="{
        'meal-preparations__task--target': placement.kind === 'target_meal',
        'meal-preparations__task--completed': placement.task.status === 'completed',
      }"
    >
      <RouterLink
        v-if="placement.task.recipe_uuid"
        :to="{ name: 'recipes-detail', params: { id: placement.task.recipe_uuid } }"
        class="meal-preparations__link"
        :aria-label="`Ouvrir la recette ${placement.task.recipe_title || ''}`.trim()"
      >
        <PreparationTaskSummary :task="placement.task" compact />
      </RouterLink>
      <div v-else class="meal-preparations__content">
        <PreparationTaskSummary :task="placement.task" compact />
      </div>
    </article>
  </section>
</template>

<style scoped>
.meal-preparations {
  display: grid;
  gap: 5px;
}

.meal-preparations__task {
  position: relative;
  min-width: 0;
  overflow: hidden;
  border: 1px solid color-mix(in srgb, var(--color-preparation) 38%, var(--color-border));
  border-radius: var(--radius-sm);
  background: var(--color-preparation-soft);
}

.meal-preparations__task::before {
  content: "";
  position: absolute;
  z-index: 1;
  inset: 0 auto 0 0;
  width: 4px;
  background: var(--color-preparation);
  pointer-events: none;
}

.meal-preparations__link,
.meal-preparations__content {
  position: relative;
  display: block;
  padding: 8px 9px 8px 12px;
}

.meal-preparations__link {
  color: inherit;
  text-decoration: none;
  transition: background-color 140ms ease;
}

.meal-preparations__link:hover {
  background: color-mix(in srgb, var(--color-preparation) 8%, transparent);
}

.meal-preparations__link:focus-visible {
  outline: 3px solid color-mix(in srgb, var(--color-preparation) 55%, transparent);
  outline-offset: -3px;
}

</style>
