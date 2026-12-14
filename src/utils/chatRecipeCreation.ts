import type { MutationProposal } from '@/types/chat'

const TOOL_NAME = 'recipe_creator_ai_create_recipe_from_url'

const asRecord = (value: unknown): Record<string, unknown> | null => (
  value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null
)

const resultFrom = (proposal: MutationProposal): Record<string, unknown> => (
  asRecord(proposal.result) ?? {}
)

const recipeNameFrom = (result: Record<string, unknown>): string | null => {
  for (const key of ['name', 'recipe_name', 'existing_recipe_name']) {
    const value = result[key]
    if (typeof value === 'string' && value.trim()) return value.trim()
  }
  return null
}

export const isRecipeCreationProposal = (proposal: MutationProposal): boolean => (
  proposal.tool.name === TOOL_NAME
)

export const recipeCreationMessage = (proposal: MutationProposal): string | null => {
  if (!isRecipeCreationProposal(proposal) || proposal.status !== 'applied') return null
  const result = resultFrom(proposal)
  const name = recipeNameFrom(result)
  const label = name ? `« ${name} »` : 'Cette recette'

  if (result.duplicate_confirmation_required === true) {
    return `${label} existe déjà dans Rekipe. Rien n’a été créé. Si vous voulez vraiment un doublon, dites « crée-la quand même ».`
  }

  return name
    ? `C’est fait : ${label} a été créée avec l’IA et ajoutée à vos recettes.`
    : 'C’est fait : la recette a été créée avec l’IA et ajoutée à vos recettes.'
}

export const shouldRefreshRecipeCatalog = (proposal: MutationProposal): boolean => {
  if (!isRecipeCreationProposal(proposal) || proposal.status !== 'applied') return false
  return resultFrom(proposal).duplicate_confirmation_required !== true
}
