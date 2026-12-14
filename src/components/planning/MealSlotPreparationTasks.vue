<script setup lang="ts">
import { computed } from 'vue'
import { formatMealLabel } from '@/components/planning/mealSlotLabels'
import type { PreparationTaskPlacement } from '@/components/planning/preparationTaskPlacement'

type SlotLabel = { slot_code: string; label: string }

const props = defineProps<{
  placements: PreparationTaskPlacement[]
  timezone: string
  availableSlotRows?: SlotLabel[]
}>()

const scheduledFormatter = computed(() => new Intl.DateTimeFormat('fr-FR', {
  timeZone: props.timezone,
  weekday: 'short',
  hour: '2-digit',
  minute: '2-digit',
}))

const targetFormatter = computed(() => new Intl.DateTimeFormat('fr-FR', {
  timeZone: props.timezone,
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
}))

const formatScheduledAt = (value: string): string => scheduledFormatter.value.format(new Date(value))
const formatTargetAt = (value: string): string => targetFormatter.value.format(new Date(value))

const targetMealLabel = (slotCode?: string | null): string => {
  if (!slotCode) return 'repas'
  return props.availableSlotRows?.find((slot) => slot.slot_code === slotCode)?.label
    ?? formatMealLabel(slotCode)
}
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
      <span class="meal-preparations__icon" aria-hidden="true">
        {{ placement.task.status === 'completed' ? '✓' : '⏱' }}
      </span>
      <div>
        <p>
          <span>{{ placement.kind === 'target_meal' ? 'Pour ce repas' : 'À anticiper' }}</span>
          <time :datetime="placement.task.scheduled_at">{{ formatScheduledAt(placement.task.scheduled_at) }}</time>
        </p>
        <strong>{{ placement.task.label }}</strong>
        <small v-if="placement.kind === 'previous_meal'">
          Pour {{ targetMealLabel(placement.task.target_slot_code) }}
          <time :datetime="placement.task.target_meal_at">{{ formatTargetAt(placement.task.target_meal_at) }}</time>
        </small>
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
  min-width: 0;
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: 7px;
  align-items: start;
  border: 1px solid color-mix(in srgb, #c58a27 42%, var(--color-border));
  border-radius: var(--radius-sm);
  padding: 7px 8px;
  background: color-mix(in srgb, #c58a27 9%, var(--color-surface));
}

.meal-preparations__task--target {
  border-color: color-mix(in srgb, var(--color-primary) 38%, var(--color-border));
  background: color-mix(in srgb, var(--color-primary) 8%, var(--color-surface));
}

.meal-preparations__task--completed {
  opacity: 0.62;
}

.meal-preparations__task--completed strong {
  text-decoration: line-through;
}

.meal-preparations__icon {
  color: #966318;
  font-size: 0.78rem;
  line-height: 1.25;
}

.meal-preparations__task--target .meal-preparations__icon {
  color: var(--color-primary-dark);
}

.meal-preparations__task > div {
  min-width: 0;
  display: grid;
  gap: 2px;
}

.meal-preparations__task p {
  display: flex;
  flex-wrap: wrap;
  gap: 3px 6px;
  margin: 0;
  color: var(--color-text-secondary);
  font-size: 0.64rem;
  font-weight: 750;
  text-transform: uppercase;
}

.meal-preparations__task strong,
.meal-preparations__task small {
  overflow: hidden;
  text-overflow: ellipsis;
}

.meal-preparations__task strong {
  color: var(--color-text-primary);
  font-size: 0.72rem;
  line-height: 1.25;
}

.meal-preparations__task small {
  color: var(--color-text-secondary);
  font-size: 0.64rem;
  line-height: 1.3;
}

.meal-preparations__task small time {
  white-space: nowrap;
}
</style>
