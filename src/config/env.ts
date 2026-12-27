import { loadRuntimeConfig } from './runtimeConfig'

const readString = (value: string | undefined, fallback: string): string =>
  value && value.trim() ? value.trim() : fallback

const readBoolean = (value: string | undefined, fallback: boolean): boolean => {
  if (value === undefined) {
    return fallback
  }

  return value.toLowerCase() === 'true'
}

const runtimeConfig = loadRuntimeConfig()

export const appConfig = {
  tenantId: readString(
    runtimeConfig.tenantId,
    readString(
      import.meta.env.VITE_TENANT_ID,
      'fc880718-cfc4-57e4-b7c5-2ceaad4199af',
    ),
  ),
  authDisabled: readBoolean(import.meta.env.VITE_AUTH_DISABLED, false),
  chatLocalUserId: readString(import.meta.env.VITE_CHAT_LOCAL_USER_ID, 'gwel-local-user'),
  keycloak: {
    baseUrl: readString(
      runtimeConfig.keycloak?.baseUrl,
      readString(import.meta.env.VITE_KEYCLOAK_BASE_URL, 'http://127.0.0.1:5990'),
    ),
    tokenUrl: import.meta.env.DEV ? import.meta.env.VITE_KEYCLOAK_TOKEN_URL : undefined,
    realm: readString(
      runtimeConfig.keycloak?.realm,
      readString(import.meta.env.VITE_KEYCLOAK_REALM, 'rekipe'),
    ),
    clientId: readString(
      runtimeConfig.keycloak?.clientId,
      readString(import.meta.env.VITE_KEYCLOAK_CLIENT_ID, 'gwel'),
    ),
  },
  services: {
    recipeApiBaseUrl: readString(import.meta.env.VITE_RECIPE_API_BASE_URL, '/api/recipe'),
    recipeAgentApiBaseUrl: readString(
      import.meta.env.VITE_RECIPE_AGENT_API_BASE_URL,
      '/api/recipe-agent',
    ),
    ingredientEnrichmentAgentApiBaseUrl: readString(
      import.meta.env.VITE_INGREDIENT_ENRICHMENT_AGENT_API_BASE_URL,
      '/api/ingredient-enrichment-agent',
    ),
    mealPlannerApiBaseUrl: readString(
      import.meta.env.VITE_MEAL_PLANNER_API_BASE_URL,
      '/api/meal-planner',
    ),
    mealPlannerAgentApiBaseUrl: readString(
      import.meta.env.VITE_MEAL_PLANNER_AGENT_API_BASE_URL,
      '/api/meal-planner-agent',
    ),
    shoppingApiBaseUrl: readString(import.meta.env.VITE_SHOPPING_API_BASE_URL, '/api/shopping'),
    shoppingAgentApiBaseUrl: readString(
      import.meta.env.VITE_SHOPPING_AGENT_API_BASE_URL,
      '/api/shopping-agent',
    ),
    mediaApiBaseUrl: readString(import.meta.env.VITE_MEDIA_API_BASE_URL, '/api/media'),
    chatAgentApiBaseUrl: readString(
      import.meta.env.VITE_CHAT_AGENT_API_BASE_URL,
      '/api/chat',
    ),
    tenantAccessApiBaseUrl: readString(
      import.meta.env.VITE_TENANT_ACCESS_API_BASE_URL,
      '/api/tenant-access',
    ),
    tenantPortabilityApiBaseUrl: readString(
      import.meta.env.VITE_TENANT_PORTABILITY_API_BASE_URL,
      '/api/tenant-portability',
    ),
  },
}

export const serviceCatalog = {
  recipes: {
    label: 'Recettes',
    apiBaseUrl: appConfig.services.recipeApiBaseUrl,
    agentBaseUrl: appConfig.services.recipeAgentApiBaseUrl,
  },
  ingredients: {
    label: 'Ingrédients',
    apiBaseUrl: appConfig.services.recipeApiBaseUrl,
    agentBaseUrl: appConfig.services.ingredientEnrichmentAgentApiBaseUrl,
  },
  planning: {
    label: 'Planification',
    apiBaseUrl: appConfig.services.mealPlannerApiBaseUrl,
    agentBaseUrl: appConfig.services.mealPlannerAgentApiBaseUrl,
  },
  shopping: {
    label: 'Courses',
    apiBaseUrl: appConfig.services.shoppingApiBaseUrl,
    agentBaseUrl: appConfig.services.shoppingAgentApiBaseUrl,
  },
}
