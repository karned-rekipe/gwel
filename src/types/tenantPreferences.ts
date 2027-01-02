export interface TenantPreferenceExclusions {
  ingredients: string[]
  groups: string[]
}

export interface TenantPreferenceFavorites {
  recipes: string[]
}

export interface MealSlotDefinition {
  code: string
  label: string
  position: number
  local_time?: string
  preparation_minutes?: number
}

export interface TenantPreferences {
  uuid: string
  version: number
  exclusions: TenantPreferenceExclusions
  favorites: TenantPreferenceFavorites
  meal_slots: MealSlotDefinition[]
  timezone?: string
  locale?: string
  unit_system?: 'metric' | 'imperial'
}

export interface TenantPreferencesUpdate {
  exclusions: TenantPreferenceExclusions
  favorites: TenantPreferenceFavorites
  meal_slots: MealSlotDefinition[]
  timezone: string
  locale: string
  unit_system: 'metric' | 'imperial'
}
