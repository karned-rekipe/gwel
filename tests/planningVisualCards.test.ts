import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const source = (path: string) => readFile(new URL(path, import.meta.url), 'utf8')

test('uses distinct shared visual codes for preparations and routines', async () => {
  const css = await source('../src/assets/main.css')

  assert.match(css, /--color-preparation: #b66a2c;/)
  assert.match(css, /--color-preparation-soft: #fbefe4;/)
  assert.match(css, /--color-routine: #39747e;/)
  assert.match(css, /--color-routine-soft: #edf5f5;/)
})

test('shows only real recipe and ingredient images as planning thumbnails', async () => {
  const thumbnails = await source('../src/components/planning/PlanningSourceThumbnails.vue')

  assert.match(thumbnails, /recipeCatalog\.recipesByUuid/)
  assert.match(thumbnails, /ingredientCatalog\.ingredients\.find/)
  assert.match(thumbnails, /ingredientDisplayMediaProfile/)
  assert.match(thumbnails, /mediaCardImageUrl/)
  assert.match(thumbnails, /if \(props\.recipeUuid\)/)
  assert.match(thumbnails, /if \(!imageUrl\) continue/)
  assert.match(thumbnails, /v-if="visibleSources\.length"/)
  assert.doesNotMatch(thumbnails, /source\.fallback/)
  assert.doesNotMatch(thumbnails, /initialFor/)
})

test('shows recipe-first preparation summaries in planning and the preparation timeline', async () => {
  const [summary, placements, timeline] = await Promise.all([
    source('../src/components/planning/PreparationTaskSummary.vue'),
    source('../src/components/planning/MealSlotPreparationTasks.vue'),
    source('../src/views/planning/PreparationTasksView.vue'),
  ])

  assert.match(summary, /PlanningSourceThumbnails/)
  assert.match(summary, /props\.task\.recipe_title \|\| props\.task\.recipe_uuid/)
  assert.match(summary, /preparation-summary__step/)
  assert.doesNotMatch(summary, /preparation-summary__meta/)
  assert.doesNotMatch(summary, /targetLabel/)
  assert.doesNotMatch(summary, /eyebrow/)
  assert.match(placements, /<PlanningSourceThumbnails/)
  assert.match(placements, /groupPreparationTasks/)
  assert.match(placements, /\? RouterLink : 'div'/)
  assert.match(placements, /name: 'recipes-detail'/)
  assert.match(placements, /var\(--color-preparation-soft\)/)
  assert.match(timeline, /<PreparationTaskSummary/)
  assert.match(timeline, /name: 'recipes-detail'/)
})

test('keeps today glanceable with header avatars, projected preparations and visual routines', async () => {
  const [daily, cell, avatars] = await Promise.all([
    source('../src/views/planning/DailyMenuView.vue'),
    source('../src/components/planning/MealSlotCell.vue'),
    source('../src/components/planning/HouseholdMemberAvatarStack.vue'),
  ])

  assert.match(daily, /projectPreparationTasksToMealSlots/)
  assert.match(daily, /:preparation-tasks="preparationTasksFor\(meal\.code\)"/)
  assert.match(daily, /daily-menu-page__meal-header/)
  assert.match(daily, /:show-expanded-participants="false"/)
  assert.match(daily, /ringed\s+size="md"/)
  assert.match(cell, /PlanningSourceThumbnails/)
  assert.match(cell, /ingredientNames\.join\(', '\)/)
  assert.doesNotMatch(cell, />\s*Récurrence\s*</)
  assert.doesNotMatch(cell, />\s*Ignorer\s*</)
  assert.match(cell, /:members="routineMembers\(occurrence\)"/)
  assert.doesNotMatch(cell, /occurrence\.recipe_snapshot\?\.title \|\| occurrence\.label/)
  assert.match(cell, /var\(--color-routine-soft\)/)
  assert.match(avatars, /member-avatar-stack--ringed/)
  assert.match(avatars, /:title="member\.name"/)
  assert.match(avatars, /v-for="member in members"/)
  assert.doesNotMatch(avatars, /member-avatar-stack__more/)
  assert.doesNotMatch(avatars, /hiddenCount/)
})
