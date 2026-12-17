import assert from 'node:assert/strict'
import test from 'node:test'

import type { MutationProposal } from '../src/types/chat.ts'
import {
  createdRecipeUuid,
  recipeCreationMessage,
  shouldRefreshRecipeCatalog,
} from '../src/utils/chatRecipeCreation.ts'

const proposal = (overrides: Partial<MutationProposal> = {}): MutationProposal => ({
  uuid: 'proposal-1',
  session_id: 'session-1',
  turn_id: 'turn-1',
  tenant_id: 'foyer-demo',
  user_id: 'local-user',
  tool: {
    name: 'recipe_creator_ai_create_recipe_from_url',
    arguments: {
      source_url: 'https://example.test/tarte-tatin',
      allow_duplicate: false,
      generate_image: true,
    },
  },
  target: {},
  before: null,
  after: null,
  warnings: [],
  expected_versions: {},
  before_digest: 'before',
  confirmation_digest: 'confirmation',
  status: 'applied',
  result: { uuid: 'recipe-1', name: 'Tarte tatin' },
  error_code: null,
  created_at: '2026-12-14T12:00:00Z',
  updated_at: '2026-12-14T12:00:00Z',
  expires_at: '2026-12-14T12:15:00Z',
  purge_at: '2026-12-15T12:00:00Z',
  ...overrides,
})

test('describes a successful AI recipe creation and refreshes the catalogue', () => {
  const created = proposal()

  assert.equal(
    recipeCreationMessage(created),
    'C’est fait : « Tarte tatin » a été créée avec l’IA et ajoutée à vos recettes.',
  )
  assert.equal(shouldRefreshRecipeCatalog(created), true)
  assert.equal(createdRecipeUuid(created), 'recipe-1')
})

test('opens a directly created onboarding recipe without an AI qualifier', () => {
  const created = proposal({
    tool: { name: 'recipe_create_recipe', arguments: {} },
    result: { recipe_uuid: 'recipe-demo', name: 'Recette de démonstration' },
  })

  assert.equal(
    recipeCreationMessage(created),
    'C’est fait : « Recette de démonstration » a été créée et ajoutée à vos recettes.',
  )
  assert.equal(createdRecipeUuid(created), 'recipe-demo')
  assert.equal(shouldRefreshRecipeCatalog(created), true)
})

test('explains a duplicate in plain language without refreshing the catalogue', () => {
  const duplicate = proposal({
    result: {
      recipe_uuid: 'recipe-existing',
      existing_recipe_name: 'Tarte tatin',
      created: false,
      duplicate_confirmation_required: true,
    },
  })

  assert.equal(
    recipeCreationMessage(duplicate),
    '« Tarte tatin » existe déjà dans Rekipe. Rien n’a été créé. Si vous voulez vraiment un doublon, dites « crée-la quand même ».',
  )
  assert.equal(shouldRefreshRecipeCatalog(duplicate), false)
})

test('ignores pending and unrelated proposals', () => {
  assert.equal(recipeCreationMessage(proposal({ status: 'pending' })), null)
  assert.equal(createdRecipeUuid(proposal({ status: 'pending' })), null)
  assert.equal(shouldRefreshRecipeCatalog(proposal({ status: 'pending' })), false)
  assert.equal(recipeCreationMessage(proposal({
    tool: { name: 'recipe_patch_recipe', arguments: {} },
  })), null)
})
