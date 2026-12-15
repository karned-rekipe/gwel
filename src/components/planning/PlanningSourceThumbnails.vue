<script setup lang="ts">
import { computed, watch } from 'vue'
import { useIngredientCatalogStore } from '@/stores/ingredientCatalogStore'
import { useRecipeCatalogStore } from '@/stores/recipeCatalogStore'
import type { MemberRoutineIngredient } from '@/types/memberMealRoutine'
import { ingredientDisplayMediaProfile } from '@/utils/ingredientImagePreview'
import { mediaCardImageUrl } from '@/utils/mediaUrls'

type ThumbnailSize = 'sm' | 'md'
type ThumbnailSource = {
  key: string
  kind: 'recipe' | 'ingredient'
  label: string
  imageUrl: string
}

const props = withDefaults(defineProps<{
  recipeUuid?: string | null
  recipeTitle?: string | null
  ingredients?: MemberRoutineIngredient[]
  size?: ThumbnailSize
  maxVisible?: number
}>(), {
  ingredients: () => [],
  size: 'sm',
  maxVisible: 3,
})

const recipeCatalog = useRecipeCatalogStore()
const ingredientCatalog = useIngredientCatalogStore()

watch(() => props.recipeUuid, (uuid) => {
  if (!uuid) return
  recipeCatalog.hydrateFromStorage()
  recipeCatalog.warmup()
}, { immediate: true })

watch(
  () => props.ingredients.map((ingredient) => ingredient.ingredient_uuid).join(','),
  (ingredientUuids) => {
    if (!ingredientUuids) return
    ingredientCatalog.hydrateFromStorage()
    ingredientCatalog.warmup()
  },
  { immediate: true },
)

const sources = computed<ThumbnailSource[]>(() => {
  const result: ThumbnailSource[] = []

  if (props.recipeUuid) {
    const recipe = recipeCatalog.recipesByUuid.get(props.recipeUuid) ?? null
    const label = recipe?.name || props.recipeTitle || 'Recette'
    const imageUrl = mediaCardImageUrl(recipe?.main_image)
    if (imageUrl) {
      result.push({
        key: `recipe:${props.recipeUuid}`,
        kind: 'recipe',
        label,
        imageUrl,
      })
    }
  }

  for (const sourceIngredient of props.ingredients) {
    const ingredient = ingredientCatalog.ingredients.find((candidate) => (
      candidate.uuid === sourceIngredient.ingredient_uuid
    ))
    const label = ingredient?.name || sourceIngredient.name || 'Ingrédient'
    const imageUrl = mediaCardImageUrl(
      ingredient ? ingredientDisplayMediaProfile(ingredient).main_image_uri : null,
    )
    if (!imageUrl) continue
    result.push({
      key: `ingredient:${sourceIngredient.ingredient_uuid}`,
      kind: 'ingredient',
      label,
      imageUrl,
    })
  }

  return result
})

const visibleSources = computed(() => sources.value.slice(0, props.maxVisible))
const hiddenCount = computed(() => Math.max(sources.value.length - visibleSources.value.length, 0))
const accessibleLabel = computed(() => sources.value.map((source) => source.label).join(', '))
</script>

<template>
  <span
    v-if="visibleSources.length"
    class="planning-thumbnails"
    :class="`planning-thumbnails--${size}`"
    role="img"
    :aria-label="accessibleLabel"
  >
    <span
      v-for="source in visibleSources"
      :key="source.key"
      class="planning-thumbnails__item"
      :class="`planning-thumbnails__item--${source.kind}`"
      :title="source.label"
    >
      <img v-auth-src="source.imageUrl" alt="" />
    </span>
    <strong v-if="hiddenCount" class="planning-thumbnails__more">+{{ hiddenCount }}</strong>
  </span>
</template>

<style scoped>
.planning-thumbnails {
  --planning-thumbnail-size: 42px;

  min-width: var(--planning-thumbnail-size);
  display: inline-flex;
  align-items: center;
  padding-left: 8px;
}

.planning-thumbnails--md {
  --planning-thumbnail-size: 58px;
}

.planning-thumbnails__item,
.planning-thumbnails__more {
  width: var(--planning-thumbnail-size);
  height: var(--planning-thumbnail-size);
  overflow: hidden;
  display: inline-grid;
  place-items: center;
  margin-left: -8px;
  border: 2px solid var(--color-surface);
  border-radius: 13px;
  flex: 0 0 auto;
  font-size: 0.82rem;
  font-weight: 850;
  line-height: 1;
  box-shadow: var(--shadow-sm);
}

.planning-thumbnails__item--recipe {
  color: var(--color-primary-dark);
  background: color-mix(in srgb, var(--color-primary) 14%, var(--color-surface));
}

.planning-thumbnails__item--ingredient {
  color: var(--color-routine-dark);
  background: var(--color-routine-soft);
}

.planning-thumbnails__item img {
  width: 100%;
  height: 100%;
  display: block;
  object-fit: cover;
}

.planning-thumbnails__more {
  width: auto;
  min-width: 28px;
  padding-inline: 5px;
  border-radius: var(--radius-full);
  color: var(--color-text-secondary);
  background: var(--color-surface-muted);
  font-size: 0.66rem;
}

@media (max-width: 520px) {
  .planning-thumbnails--md {
    --planning-thumbnail-size: 50px;
  }
}
</style>
