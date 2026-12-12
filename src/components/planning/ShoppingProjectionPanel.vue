<script setup lang="ts">
import type { HouseholdMember } from '@/types/householdMember'
import type { ShoppingProjection } from '@/types/mealPlan'

const props = defineProps<{
  projection: ShoppingProjection | null
  loading?: boolean
  householdMembers?: HouseholdMember[]
  ingredientNames?: Record<string, string>
}>()

const memberLabel = (memberId: string | null | undefined): string => {
  if (!memberId) return 'Membre non renseigné'
  return props.householdMembers?.find((member) => member.uuid === memberId)?.name ?? memberId
}

const warningLabel = (warning: ShoppingProjection['warnings'][number]): string => {
  if (warning.code === 'missing_quantity') return 'Quantité à vérifier'
  if (warning.code === 'missing_unit') return 'Unité à vérifier'
  if (warning.code === 'unit_mismatch') return 'Unités incompatibles'
  return warning.code
}

const ingredientLabel = (ingredientUuid: string): string => (
  props.ingredientNames?.[ingredientUuid]
  ?? props.projection?.ingredients.find((ingredient) => ingredient.ingredient_uuid === ingredientUuid)?.name
  ?? ingredientUuid
)
</script>

<template>
  <aside class="projection-panel">
    <h2>Projection courses</h2>
    <p v-if="loading" class="projection-panel__muted">Chargement…</p>
    <p v-else-if="!projection" class="projection-panel__muted">Aucune projection chargée.</p>
    <template v-else>
      <dl class="projection-panel__stats">
        <div><dt>Ingrédients</dt><dd>{{ projection.totals.ingredients_count }}</dd></div>
        <div><dt>Groupes</dt><dd>{{ projection.totals.groups_count }}</dd></div>
        <div><dt>Personnes-repas</dt><dd>{{ projection.totals.headcount_days }}</dd></div>
      </dl>
      <ul class="projection-panel__list">
        <li v-for="item in projection.ingredients" :key="`${item.ingredient_uuid}-${item.aggregated.unit}`">
          <div>
            <span>{{ item.name || item.ingredient_uuid }}</span>
            <small
              v-for="line in item.lines.filter((candidate) => candidate.source_type === 'member_routine')"
              :key="line.occurrence_uuid ?? `${line.routine_uuid}-${line.member_id}-${line.slot_date}`"
            >
              {{ line.routine_label || line.routine_uuid || 'Habitude' }} · {{ memberLabel(line.member_id) }}
            </small>
          </div>
          <strong>{{ Number(item.aggregated.quantity.toFixed(2)) }} {{ item.aggregated.unit }}</strong>
        </li>
      </ul>
      <section v-if="projection.warnings.length" class="projection-panel__warnings" aria-label="Alertes de projection">
        <h3>À vérifier</h3>
        <ul>
          <li
            v-for="warning in projection.warnings"
            :key="`${warning.code}-${warning.ingredient_uuid ?? 'global'}-${warning.member_id ?? 'member'}-${warning.routine_uuid ?? 'routine'}`"
          >
            <strong>{{ warningLabel(warning) }}</strong>
            <span v-if="warning.ingredient_uuid">Ingrédient : {{ ingredientLabel(warning.ingredient_uuid) }}</span>
            <span v-if="warning.member_id">{{ memberLabel(warning.member_id) }}</span>
            <span v-if="warning.routine_uuid">{{ warning.routine_uuid }}</span>
            <small v-if="warning.details">{{ warning.details }}</small>
          </li>
        </ul>
      </section>
    </template>
  </aside>
</template>

<style scoped>
.projection-panel {
  display: grid;
  gap: 12px;
  padding: 18px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface);
}

.projection-panel h2 {
  margin: 0;
  font-size: 1.05rem;
}

.projection-panel__muted {
  margin: 0;
  color: var(--color-text-secondary);
}

.projection-panel__stats {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
  margin: 0;
}

.projection-panel__stats div {
  padding: 8px;
  border-radius: var(--radius-sm);
  background: var(--color-surface-muted);
}

.projection-panel__stats dt {
  color: var(--color-text-secondary);
  font-size: 0.78rem;
}

.projection-panel__stats dd {
  margin: 2px 0 0;
  font-weight: 650;
}

.projection-panel__list {
  display: grid;
  gap: 8px;
  padding: 0;
  margin: 0;
  list-style: none;
}

.projection-panel__list li {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  border-bottom: 1px solid var(--color-border);
  padding-bottom: 8px;
}

.projection-panel__list li > div,
.projection-panel__warnings li {
  display: grid;
  gap: 3px;
}

.projection-panel__list small,
.projection-panel__warnings span,
.projection-panel__warnings small {
  color: var(--color-text-secondary);
  font-size: 0.76rem;
}

.projection-panel__warnings {
  display: grid;
  gap: 8px;
  padding: 10px;
  border: 1px solid color-mix(in srgb, var(--color-danger) 24%, var(--color-border));
  border-radius: var(--radius-sm);
  background: color-mix(in srgb, var(--color-danger) 6%, var(--color-surface));
}

.projection-panel__warnings h3,
.projection-panel__warnings ul {
  margin: 0;
}

.projection-panel__warnings ul {
  display: grid;
  gap: 8px;
  padding-left: 18px;
}
</style>
