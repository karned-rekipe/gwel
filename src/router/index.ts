import { createRouter, createWebHistory } from 'vue-router'
import { useTenantSessionStore } from '@/stores/tenantSessionStore'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/',
      name: 'planning-today',
      component: () => import('../views/planning/DailyMenuView.vue'),
      meta: {
        title: 'Menu du jour',
      },
    },
    {
      path: '/recipes',
      name: 'recipes-home',
      component: () => import('../views/HomeView.vue'),
      meta: {
        title: 'Recettes',
      },
    },
    {
      path: '/recipes/:id',
      name: 'recipes-detail',
      component: () => import('../views/RecipeDetailView.vue'),
      meta: {
        title: 'Fiche recette',
      },
    },
    {
      path: '/recipes/:id/edit',
      name: 'recipes-edit',
      component: () => import('../views/RecipeEditView.vue'),
      meta: {
        title: 'Modifier la recette',
      },
    },
    {
      path: '/recipes/new',
      name: 'recipes-new',
      component: () => import('../views/RecipeAddView.vue'),
      meta: {
        title: 'Nouvelle recette',
      },
    },
    {
      path: '/ingredients',
      name: 'ingredients-home',
      component: () => import('../views/IngredientListView.vue'),
      meta: {
        title: 'Ingrédients',
      },
    },
    {
      path: '/ingredients/runs',
      name: 'ingredient-enrichment-runs',
      component: () => import('../views/IngredientEnrichmentRunsView.vue'),
      meta: {
        title: 'Runs ingrédients',
      },
    },
    {
      path: '/ingredients/:id',
      name: 'ingredients-detail',
      component: () => import('../views/IngredientDetailView.vue'),
      meta: {
        title: 'Fiche ingrédient',
      },
    },
    {
      path: '/equipment',
      name: 'equipment-home',
      component: () => import('../views/EquipmentListView.vue'),
      meta: {
        title: 'Équipements',
      },
    },
    {
      path: '/equipment/:id',
      name: 'equipment-detail',
      component: () => import('../views/EquipmentDetailView.vue'),
      meta: {
        title: 'Fiche équipement',
      },
    },
    {
      path: '/settings',
      name: 'settings-home',
      component: () => import('../views/SettingsHomeView.vue'),
      meta: {
        title: 'Configuration',
      },
    },
    {
      path: '/invitations',
      name: 'invitations',
      component: () => import('../views/InvitationAcceptanceView.vue'),
      meta: {
        title: 'Invitations',
      },
    },
    {
      path: '/tenants',
      name: 'tenant-selection',
      component: () => import('../views/TenantSelectionView.vue'),
      meta: {
        title: 'Choisir un espace',
      },
    },
    {
      path: '/settings/users',
      name: 'settings-users',
      component: () => import('../views/TenantUsersView.vue'),
      meta: {
        title: 'Utilisateurs',
        requiresTenantAdmin: true,
      },
    },
    {
      path: '/settings/groups',
      name: 'settings-groups',
      component: () => import('../views/IngredientSettingsView.vue'),
      props: { section: 'groups' },
      meta: {
        title: 'Groupes d’ingrédients',
      },
    },
    {
      path: '/settings/rayons',
      name: 'settings-rayons',
      component: () => import('../views/IngredientSettingsView.vue'),
      props: { section: 'rayons' },
      meta: {
        title: 'Rayons',
      },
    },
    {
      path: '/settings/suppliers',
      name: 'settings-suppliers',
      component: () => import('../views/IngredientSettingsView.vue'),
      props: { section: 'suppliers' },
      meta: {
        title: 'Fournisseurs',
      },
    },
    {
      path: '/settings/maintenance',
      name: 'settings-maintenance',
      component: () => import('../views/IngredientSettingsView.vue'),
      props: { section: 'maintenance' },
      meta: {
        title: 'Maintenance du catalogue',
      },
    },
    {
      path: '/settings/tags',
      name: 'tags-home',
      component: () => import('../views/TagListView.vue'),
      meta: {
        title: 'Réglages tags',
      },
    },
    {
      path: '/settings/tags/:id',
      name: 'tags-detail',
      component: () => import('../views/TagDetailView.vue'),
      meta: {
        title: 'Fiche tag',
      },
    },
    {
      path: '/settings/ingredients',
      name: 'ingredient-settings',
      redirect: { name: 'settings-home' },
    },
    {
      path: '/tags',
      redirect: { name: 'tags-home' },
    },
    {
      path: '/tags/:id',
      redirect: (to) => ({ name: 'tags-detail', params: { id: to.params.id } }),
    },
    {
      path: '/planning',
      name: 'planning-list',
      component: () => import('../views/planning/PlanningListView.vue'),
      meta: {
        title: 'Planification',
      },
    },
    {
      path: '/planning/new',
      redirect: { name: 'planning-list' },
    },
    {
      path: '/planning/preparations',
      name: 'planning-preparations',
      component: () => import('../views/planning/PreparationTasksView.vue'),
      meta: {
        title: 'À préparer',
      },
    },
    {
      path: '/planning/preferences',
      name: 'planning-preferences',
      redirect: { name: 'planning-list', query: { settings: 'hub' } },
    },
    {
      path: '/planning/preferences/people',
      name: 'planning-settings-people',
      redirect: { name: 'planning-list', query: { settings: 'people' } },
    },
    {
      path: '/planning/preferences/vacations',
      name: 'planning-settings-vacations',
      redirect: { name: 'planning-list', query: { settings: 'vacations' } },
    },
    {
      path: '/planning/preferences/attendance',
      name: 'planning-settings-attendance',
      redirect: { name: 'planning-list', query: { settings: 'attendance' } },
    },
    {
      path: '/planning/preferences/meals',
      name: 'planning-settings-meals',
      redirect: { name: 'planning-list', query: { settings: 'meals' } },
    },
    {
      path: '/planning/:uuid',
      name: 'planning-detail',
      component: () => import('../views/planning/PlanningDetailView.vue'),
      props: true,
      meta: {
        title: 'Plan de repas',
      },
    },
    {
      path: '/shopping',
      name: 'shopping-home',
      component: () => import('../views/ShoppingView.vue'),
      meta: {
        title: 'Courses',
      },
    },
    {
      path: '/recipe/:id',
      redirect: (to) => ({ name: 'recipes-detail', params: { id: to.params.id } }),
    },
    {
      path: '/add',
      redirect: { name: 'recipes-new' },
    },
    {
      path: '/:pathMatch(.*)*',
      name: 'not-found',
      redirect: { name: 'planning-today' },
    },
  ],
})

router.beforeEach(async (to) => {
  const tenantSession = useTenantSessionStore()
  if (
    tenantSession.tenants.length > 1
    && !tenantSession.activeTenantId
    && to.name !== 'tenant-selection'
  ) {
    return { name: 'tenant-selection', query: { redirect: to.fullPath } }
  }
  if (!tenantSession.tenants.length && to.name !== 'invitations') {
    return { name: 'invitations' }
  }
  if (to.meta.requiresTenantAdmin && !tenantSession.isAdmin) {
    return { name: 'settings-home' }
  }
  return true
})

router.afterEach((to) => {
  const title = (to.meta.title as string) || 'Rekipe'
  document.title = `${title} | Rekipe`
})

export default router
