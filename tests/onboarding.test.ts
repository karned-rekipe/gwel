import assert from 'node:assert/strict'
import test from 'node:test'

import type { OnboardingReadiness } from '../src/types/chat.ts'
import {
  groupOnboardingEvidence,
  canContinueOnboarding,
  onboardingCompletedCount,
  onboardingStatusLabels,
} from '../src/utils/onboarding.ts'

const readiness: OnboardingReadiness = {
  ready: false,
  estimated_minutes: 5,
  next_question: 'Comment souhaitez-vous créer votre recette ?',
  evidence: [
    {
      key: 'identity',
      level: 'required',
      state: 'complete',
      owner: 'tenant-access',
      read_tool: 'jwt',
      correction_tools: [],
      message: 'Identité prête',
      details: {},
    },
    {
      key: 'recipe',
      level: 'required',
      state: 'missing',
      owner: 'recipe',
      read_tool: 'recipe_list_recipes',
      correction_tools: ['recipe_create_recipe'],
      message: 'Créez une recette',
      details: {},
    },
    {
      key: 'people',
      level: 'recommended',
      state: 'missing',
      owner: 'meal-planner',
      read_tool: 'planning_list_household_members',
      correction_tools: ['planning_create_household_member'],
      message: 'Ajoutez le foyer',
      details: {},
    },
  ],
}

test('onboarding evidence stays grouped by product priority', () => {
  const groups = groupOnboardingEvidence(readiness)

  assert.deepEqual(groups.map((group) => group.level), ['required', 'recommended'])
  assert.equal(groups[0]?.items.length, 2)
  assert.equal(onboardingCompletedCount(readiness), 1)
})

test('onboarding state exposes explicit resume and terminal actions', () => {
  assert.equal(canContinueOnboarding('collecting'), true)
  assert.equal(canContinueOnboarding('proposal_ready'), true)
  assert.equal(canContinueOnboarding('blocked'), false)
  assert.equal(canContinueOnboarding('applying'), false)
  assert.equal(canContinueOnboarding('completed'), false)
  assert.equal(canContinueOnboarding('cancelled'), false)
  assert.match(onboardingStatusLabels.cancelled, /annulé/)
})
