<script setup lang="ts">
import { RouterLink } from 'vue-router'
import { computed } from 'vue'
import PlanningSourceThumbnails from '@/components/planning/PlanningSourceThumbnails.vue'
import { groupPreparationTasks } from '@/components/planning/groupPreparationTasks'
import type { PreparationTaskPlacement } from '@/components/planning/preparationTaskPlacement'

const props = defineProps<{
  placements: PreparationTaskPlacement[]
}>()
const groups = computed(() => groupPreparationTasks(props.placements))
</script>

<template>
  <section class="meal-preparations" aria-label="Préparations à prévoir">
    <article
      v-for="group in groups"
      :key="group[0]!.task.uuid"
      class="meal-preparations__task"
    >
      <component
        :is="group[0]!.task.recipe_uuid ? RouterLink : 'div'"
        :to="group[0]!.task.recipe_uuid ? { name: 'recipes-detail', params: { id: group[0]!.task.recipe_uuid } } : undefined"
        class="meal-preparations__content"
        :class="{ 'meal-preparations__link': group[0]!.task.recipe_uuid }"
      >
        <PlanningSourceThumbnails
          :recipe-uuid="group[0]!.task.recipe_uuid"
          :recipe-title="group[0]!.task.recipe_title"
          size="sm"
        />
        <div class="meal-preparations__details">
          <strong>{{ group[0]!.task.recipe_title || group[0]!.task.recipe_uuid || 'Recette' }}</strong>
          <ul>
            <li v-for="placement in group" :key="placement.task.uuid"
              :class="{ 'meal-preparations__step--completed': placement.task.status === 'completed' }"
            ><span v-if="placement.kind === 'following_meal'">Après le repas prévu — </span>{{ placement.task.label }}</li>
          </ul>
        </div>
      </component>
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

.meal-preparations__content {
  position: relative;
  display: flex;
  align-items: flex-start;
  gap: 9px;
  padding: 8px 9px 8px 12px;
}

.meal-preparations__link {
  color: inherit;
  text-decoration: none;
}

.meal-preparations__link:hover {
  background: color-mix(in srgb, var(--color-preparation) 8%, transparent);
}

.meal-preparations__link:focus-visible {
  outline: 3px solid color-mix(in srgb, var(--color-preparation) 55%, transparent);
  outline-offset: -3px;
}

.meal-preparations__details { min-width: 0; font-size: 0.76rem; }
.meal-preparations__details ul { margin: 3px 0 0; padding-left: 1.15em; font-size: 0.7rem; }
.meal-preparations__step--completed { opacity: 0.62; text-decoration: line-through; }

</style>
