<script setup lang="ts">
import { useQueryClient } from '@tanstack/vue-query'
import { computed, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import AppButton from '@/components/atoms/AppButton.vue'
import AppInput from '@/components/atoms/AppInput.vue'
import IngredientCard from '@/components/ingredients/IngredientCard.vue'
import IconActionButton from '@/components/resources/IconActionButton.vue'
import ResourceList from '@/components/resources/ResourceList.vue'
import ResourceRow from '@/components/resources/ResourceRow.vue'
import ResourceSearchBar from '@/components/resources/ResourceSearchBar.vue'
import SettingsNavigation from '@/components/settings/SettingsNavigation.vue'
import {
  useCreateIngredientGroup,
  useCreateIngredientRayon,
  useDeleteIngredientGroup,
  useDeleteIngredientRayon,
  useIngredientDuplicates,
  useIngredientGroups,
  useIngredientRayons,
  useMergeIngredientDuplicates,
  useRunIngredientEnrichmentBatch,
  useUpdateIngredientGroup,
  useUpdateIngredientRayon,
} from '@/composables/useCatalogQueries'
import { ingredientService } from '@/services/ingredientService'
import { shoppingService } from '@/services/shoppingService'
import { supplierKeys } from '@/composables/useSupplierQueries'
import type { PaginationInfo } from '@/types/api'
import type { DuplicateGroup, DuplicateItem, Ingredient, IngredientGroup, IngredientRayon } from '@/types/recipe'
import type { Supplier, SupplierType } from '@/types/shopping'

type Tab = 'groups' | 'rayons' | 'suppliers' | 'maintenance'

const props = defineProps<{
  section: Tab
}>()

const router = useRouter()
const activeTab = computed(() => props.section)
const groupSearchTerm = ref('')
const rayonSearchTerm = ref('')
const supplierSearchTerm = ref('')
const searchTerm = computed({
  get: () => {
    if (activeTab.value === 'groups') return groupSearchTerm.value
    if (activeTab.value === 'rayons') return rayonSearchTerm.value
    if (activeTab.value === 'suppliers') return supplierSearchTerm.value
    return ''
  },
  set: (value: string) => {
    if (activeTab.value === 'groups') groupSearchTerm.value = value
    if (activeTab.value === 'rayons') rayonSearchTerm.value = value
    if (activeTab.value === 'suppliers') supplierSearchTerm.value = value
  },
})
const editingUuid = ref<string | null>(null)
const deleteError = ref('')
const form = reactive({ name: '', description: '', sortOrder: '0' })
const supplierForm = reactive({ name: '', supplierType: 'store' as SupplierType, notes: '' })
const suppliers = ref<Supplier[]>([])
const supplierPagination = ref<PaginationInfo | null>(null)
const supplierPage = ref(1)
const isLoadingSuppliers = ref(false)
const isFetchingMoreSuppliers = ref(false)
const isCreatingSupplier = ref(false)
const isUpdatingSupplier = ref(false)
const supplierMessage = ref('')
const maintenanceMessage = ref('')
const incompleteIngredients = ref<Ingredient[]>([])
const isLoadingIncompleteIngredients = ref(false)
const duplicateTargets = reactive<Record<string, string>>({})

const {
  data: groups,
  error: groupsError,
  isLoading: isLoadingGroups,
} = useIngredientGroups(groupSearchTerm)
const {
  data: rayons,
  error: rayonsError,
  isLoading: isLoadingRayons,
} = useIngredientRayons(rayonSearchTerm)
const { mutate: createGroup, isPending: isCreatingGroup } = useCreateIngredientGroup()
const { mutate: updateGroup, isPending: isUpdatingGroup } = useUpdateIngredientGroup()
const { mutate: deleteGroup, isPending: isDeletingGroup } = useDeleteIngredientGroup()
const { mutate: createRayon, isPending: isCreatingRayon } = useCreateIngredientRayon()
const { mutate: updateRayon, isPending: isUpdatingRayon } = useUpdateIngredientRayon()
const { mutate: deleteRayon, isPending: isDeletingRayon } = useDeleteIngredientRayon()
const { data: duplicateGroups, refetch: refetchDuplicates } = useIngredientDuplicates()
const queryClient = useQueryClient()
const { mutate: runEnrichmentBatch, isPending: isRunningEnrichmentBatch } = useRunIngredientEnrichmentBatch()
const { mutate: mergeDuplicates, isPending: isMerging } = useMergeIngredientDuplicates()

const rows = computed(() => (activeTab.value === 'groups' ? groups.value ?? [] : rayons.value ?? []))
const editingRow = computed(() => rows.value.find((row) => row.uuid === editingUuid.value) ?? null)
const isLoadingRows = computed(() => activeTab.value === 'groups' ? isLoadingGroups.value : isLoadingRayons.value)
const rowsError = computed(() => activeTab.value === 'groups' ? groupsError.value : rayonsError.value)
const rowsErrorMessage = computed(() => {
  const error = rowsError.value
  return error instanceof Error ? error.message : 'Chargement impossible.'
})
const isBusy = computed(() => isCreatingGroup.value || isUpdatingGroup.value || isCreatingRayon.value || isUpdatingRayon.value)
const isDeleting = computed(() => isDeletingGroup.value || isDeletingRayon.value)
const hasMoreSuppliers = computed(() => supplierPagination.value?.has_next ?? false)
const isSavingSupplier = computed(() => isCreatingSupplier.value || isUpdatingSupplier.value)
const hasIncompleteIngredients = computed(() => incompleteIngredients.value.length > 0)
const sectionTitle = computed(() => ({
  groups: 'Groupes',
  rayons: 'Rayons',
  suppliers: 'Fournisseurs',
  maintenance: 'Maintenance',
})[activeTab.value])
const searchPlaceholder = computed(() => ({
  groups: 'Rechercher un groupe',
  rayons: 'Rechercher un rayon',
  suppliers: 'Rechercher un fournisseur',
  maintenance: '',
})[activeTab.value])

const supplierTypeLabels: Record<SupplierType, string> = {
  store: 'Magasin',
  producer: 'Producteur',
  online: 'En ligne',
  other: 'Autre',
}

const resetForm = (): void => {
  form.name = ''
  form.description = ''
  form.sortOrder = '0'
  supplierForm.name = ''
  supplierForm.supplierType = 'store'
  supplierForm.notes = ''
  editingUuid.value = null
}

const loadSection = async (tab: Tab): Promise<void> => {
  deleteError.value = ''
  supplierMessage.value = ''
  resetForm()
  if (tab === 'suppliers' && suppliers.value.length === 0) {
    await loadSuppliers(true)
  }
  if (tab === 'maintenance') {
    await Promise.all([loadIncompleteIngredients(), refetchDuplicates()])
  }
}

const isIngredientIncomplete = (ingredient: Ingredient): boolean =>
  ingredient.enrichment_profile.missing_fields.length > 0
  || ingredient.enrichment_profile.status === 'missing'
  || ingredient.enrichment_profile.status === 'partial'

const loadIncompleteIngredients = async (): Promise<void> => {
  isLoadingIncompleteIngredients.value = true
  maintenanceMessage.value = ''
  try {
    const result: Ingredient[] = []
    let page = 1
    const visitedPages = new Set<number>()
    while (!visitedPages.has(page)) {
      visitedPages.add(page)
      const response = await ingredientService.getPage({ page, per_page: 100 })
      result.push(...response.data.filter(isIngredientIncomplete))
      const nextPage = response.pagination.next_page
      if (!nextPage) break
      page = nextPage
    }
    incompleteIngredients.value = result
  } catch (err) {
    maintenanceMessage.value = err instanceof Error ? err.message : 'Chargement des ingrédients incomplets impossible.'
  } finally {
    isLoadingIncompleteIngredients.value = false
  }
}

const enrichIncompleteIngredients = (): void => {
  const ingredientUuids = incompleteIngredients.value.map((ingredient) => ingredient.uuid)
  if (!ingredientUuids.length) {
    maintenanceMessage.value = 'Aucun ingrédient incomplet à enrichir.'
    return
  }
  runEnrichmentBatch(
    { ingredientUuids, continueOnError: true },
    {
      onSuccess: (result) => {
        const enrichedByUuid = new Map(result.ingredients.map((ingredient) => [ingredient.uuid, ingredient]))
        incompleteIngredients.value = incompleteIngredients.value.map(
          (ingredient) => enrichedByUuid.get(ingredient.uuid) ?? ingredient,
        )
        const failedCount = result.runs.filter((run) => run.status === 'failed').length
        maintenanceMessage.value = `${result.runs.length - failedCount} enrichissement(s) lancé(s), ${failedCount} échec(s).`
      },
      onError: (err) => {
        maintenanceMessage.value = err.message
      },
    },
  )
}

const mergeDuplicateGroup = (group: DuplicateGroup): void => {
  const targetUuid = duplicateTargets[group.normalized_name]
  if (!targetUuid) return
  mergeDuplicates(
    {
      target_uuid: targetUuid,
      duplicate_uuids: group.items.filter((item) => item.uuid !== targetUuid).map((item) => item.uuid),
    },
    {
      onSuccess: async () => {
        maintenanceMessage.value = `Fusion réalisée pour ${group.normalized_name}.`
        delete duplicateTargets[group.normalized_name]
        await refetchDuplicates()
      },
      onError: (err) => {
        maintenanceMessage.value = err.message
      },
    },
  )
}

const duplicateTargetName = (group: DuplicateGroup): string =>
  group.items.find((item) => item.uuid === duplicateTargets[group.normalized_name])?.name ?? ''

const openDuplicateIngredient = (item: DuplicateItem): void => {
  void router.push({ name: 'ingredients-detail', params: { id: item.uuid } })
}

const editRow = (row: IngredientGroup | IngredientRayon): void => {
  editingUuid.value = row.uuid
  form.name = row.name
  form.description = row.description ?? ''
  form.sortOrder = String(row.sort_order ?? 0)
}

const editSupplier = (supplier: Supplier): void => {
  editingUuid.value = supplier.uuid
  supplierForm.name = supplier.name
  supplierForm.supplierType = supplier.supplier_type
  supplierForm.notes = supplier.notes ?? ''
}

const submit = (): void => {
  if (activeTab.value === 'suppliers') {
    void submitSupplier()
    return
  }

  const payload = {
    name: form.name.trim(),
    description: form.description.trim() || null,
    sort_order: Number(form.sortOrder) || 0,
  }
  if (!payload.name) return

  if (activeTab.value === 'groups') {
    if (editingUuid.value) updateGroup({ uuid: editingUuid.value, data: payload }, { onSuccess: resetForm })
    else createGroup(payload, { onSuccess: resetForm })
    return
  }

  if (editingUuid.value) updateRayon({ uuid: editingUuid.value, data: payload }, { onSuccess: resetForm })
  else createRayon(payload, { onSuccess: resetForm })
}

const removeRow = (row: IngredientGroup | IngredientRayon): void => {
  if (!window.confirm(`Supprimer « ${row.name} » ?`)) return
  deleteError.value = ''
  const options = {
    onSuccess: resetForm,
    onError: (err: Error) => { deleteError.value = err.message },
  }
  if (activeTab.value === 'groups') deleteGroup(row.uuid, options)
  else deleteRayon(row.uuid, options)
}

const removeEditingRow = (): void => {
  if (editingRow.value) removeRow(editingRow.value)
}

const loadSuppliers = async (reset = false): Promise<void> => {
  if (reset) {
    deleteError.value = ''
    supplierPage.value = 1
    supplierPagination.value = null
    suppliers.value = []
  }
  isLoadingSuppliers.value = reset
  isFetchingMoreSuppliers.value = !reset
  try {
    const response = await shoppingService.listSuppliers({
      page: supplierPage.value,
      per_page: 20,
      name: supplierSearchTerm.value.trim() || undefined,
    })
    suppliers.value = reset ? response.data : [...suppliers.value, ...response.data]
    supplierPagination.value = response.pagination
  } catch (err) {
    deleteError.value = err instanceof Error ? err.message : 'Chargement fournisseurs impossible.'
  } finally {
    isLoadingSuppliers.value = false
    isFetchingMoreSuppliers.value = false
  }
}

const loadMoreSuppliers = async (): Promise<void> => {
  if (!hasMoreSuppliers.value || isFetchingMoreSuppliers.value) return
  supplierPage.value = supplierPagination.value?.next_page ?? supplierPage.value + 1
  await loadSuppliers()
}

const loadRemainingSuppliers = async (): Promise<void> => {
  if (!hasMoreSuppliers.value || isFetchingMoreSuppliers.value) return
  isFetchingMoreSuppliers.value = true
  try {
    while (supplierPagination.value?.has_next) {
      supplierPage.value = supplierPagination.value.next_page ?? supplierPage.value + 1
      const response = await shoppingService.listSuppliers({
        page: supplierPage.value,
        per_page: 20,
        name: supplierSearchTerm.value.trim() || undefined,
      })
      suppliers.value = [...suppliers.value, ...response.data]
      supplierPagination.value = response.pagination
    }
  } catch (err) {
    deleteError.value = err instanceof Error ? err.message : 'Chargement fournisseurs impossible.'
  } finally {
    isFetchingMoreSuppliers.value = false
  }
}

const submitSupplier = async (): Promise<void> => {
  const name = supplierForm.name.trim()
  if (!name) return
  deleteError.value = ''
  supplierMessage.value = ''

  const payload = {
    name,
    supplier_type: supplierForm.supplierType,
    notes: supplierForm.notes.trim() || null,
  }

  if (editingUuid.value) {
    const supplier = suppliers.value.find((candidate) => candidate.uuid === editingUuid.value)
    if (!supplier) {
      deleteError.value = 'Fournisseur introuvable.'
      return
    }
    isUpdatingSupplier.value = true
    try {
      const updated = await shoppingService.updateSupplier(supplier.uuid, supplier.version, payload)
      await queryClient.invalidateQueries({ queryKey: supplierKeys.all })
      resetForm()
      await loadSuppliers(true)
      supplierMessage.value = `${updated.name} a été mis à jour.`
    } catch (err) {
      deleteError.value = err instanceof Error ? err.message : 'Modification fournisseur impossible.'
    } finally {
      isUpdatingSupplier.value = false
    }
    return
  }

  isCreatingSupplier.value = true
  try {
    await shoppingService.createSupplier(payload)
    resetForm()
    await loadSuppliers(true)
    await queryClient.invalidateQueries({ queryKey: supplierKeys.all })
    supplierMessage.value = `${name} a été créé.`
  } catch (err) {
    deleteError.value = err instanceof Error ? err.message : 'Création fournisseur impossible.'
  } finally {
    isCreatingSupplier.value = false
  }
}

watch(supplierSearchTerm, () => {
  if (activeTab.value === 'suppliers') void loadSuppliers(true)
})

watch(
  () => props.section,
  (section) => {
    void loadSection(section)
  },
  { immediate: true },
)
</script>

<template>
  <main class="settings-view">
    <SettingsNavigation :title="sectionTitle" />

    <section v-if="activeTab === 'groups' || activeTab === 'rayons'" class="settings-view__editor">
      <AppInput id="setting-name" v-model="form.name" label="Nom" placeholder="Légumes" />
      <AppInput id="setting-description" v-model="form.description" label="Description" placeholder="Optionnel" />
      <AppInput id="setting-order" v-model="form.sortOrder" type="number" label="Ordre" placeholder="0" />
      <div class="settings-view__actions">
        <AppButton v-if="editingUuid" variant="danger" :disabled="isDeleting" @click="removeEditingRow">
          Supprimer
        </AppButton>
        <AppButton v-if="editingUuid" variant="secondary" @click="resetForm">Annuler</AppButton>
        <AppButton :disabled="!form.name.trim() || isBusy" @click="submit">{{ editingUuid ? 'Enregistrer' : 'Créer' }}</AppButton>
      </div>
    </section>

    <section v-else-if="activeTab === 'suppliers'" class="settings-view__editor">
      <AppInput id="supplier-name" v-model="supplierForm.name" label="Nom" placeholder="Biocoop" />
      <label class="settings-view__field">
        <span>Type</span>
        <select v-model="supplierForm.supplierType">
          <option value="store">Magasin</option>
          <option value="producer">Producteur</option>
          <option value="online">En ligne</option>
          <option value="other">Autre</option>
        </select>
      </label>
      <AppInput id="supplier-notes" v-model="supplierForm.notes" label="Notes" placeholder="Optionnel" />
      <div class="settings-view__actions">
        <AppButton v-if="editingUuid" variant="secondary" :disabled="isSavingSupplier" @click="resetForm">Annuler</AppButton>
        <AppButton :disabled="!supplierForm.name.trim() || isSavingSupplier" @click="submit">
          {{ editingUuid ? 'Enregistrer' : 'Créer' }}
        </AppButton>
      </div>
    </section>

    <p v-if="deleteError" class="settings-view__error">{{ deleteError }}</p>
    <p v-if="supplierMessage" class="settings-view__success" role="status">{{ supplierMessage }}</p>
    <p v-if="maintenanceMessage" class="settings-view__error settings-view__error--neutral">{{ maintenanceMessage }}</p>

    <ResourceList
      v-if="activeTab === 'groups' || activeTab === 'rayons'"
      class="settings-view__list"
      :is-loading="isLoadingRows"
      :is-error="!!rowsError"
      :error-message="rowsErrorMessage"
      :is-empty="!isLoadingRows && rows.length === 0"
      :loaded-count="rows.length"
      :total="rows.length"
    >
      <template #toolbar>
        <ResourceSearchBar v-model="searchTerm" :placeholder="searchPlaceholder" />
      </template>

      <ResourceRow
        v-for="row in rows"
        :key="row.uuid"
        columns="minmax(0, 1.15fr) minmax(0, 1fr) auto auto"
        @click="editRow(row)"
      >
        <div class="settings-view__identity">
          <strong>{{ row.name }}</strong>
          <small>{{ row.slug }}</small>
        </div>
        <span>{{ row.description || 'Aucune description' }}</span>
        <span class="settings-view__order">Ordre {{ row.sort_order }}</span>
        <span class="settings-view__row-actions">
          <IconActionButton label="Modifier" icon="✎" @click="editRow(row)" />
        </span>
      </ResourceRow>
    </ResourceList>

    <ResourceList
      v-else-if="activeTab === 'suppliers'"
      class="settings-view__list"
      :is-loading="isLoadingSuppliers"
      :is-empty="!isLoadingSuppliers && suppliers.length === 0"
      :loaded-count="suppliers.length"
      :total="supplierPagination?.total ?? suppliers.length"
      :per-page="20"
      :has-next="hasMoreSuppliers"
      :is-fetching-more="isFetchingMoreSuppliers"
      @load-more="loadMoreSuppliers"
      @load-remaining="loadRemainingSuppliers"
    >
      <template #toolbar>
        <ResourceSearchBar v-model="searchTerm" :placeholder="searchPlaceholder" />
      </template>

      <ResourceRow
        v-for="supplier in suppliers"
        :key="supplier.uuid"
        columns="minmax(0, 1.1fr) minmax(0, 1fr) auto"
        @click="editSupplier(supplier)"
      >
        <div class="settings-view__identity">
          <strong>{{ supplier.name }}</strong>
          <small>{{ supplierTypeLabels[supplier.supplier_type] }}</small>
        </div>
        <span>{{ supplier.notes || 'Aucune note' }}</span>
        <span class="settings-view__row-actions">
          <IconActionButton label="Modifier" icon="✎" :disabled="isSavingSupplier" @click="editSupplier(supplier)" />
        </span>
      </ResourceRow>
    </ResourceList>

    <section v-else class="settings-view__maintenance">
      <article class="settings-view__maintenance-card">
        <div>
          <h2>Enrichissement ingrédients</h2>
          <p>
            {{ isLoadingIncompleteIngredients ? 'Analyse du catalogue...' : `${incompleteIngredients.length} fiche(s) incomplète(s)` }}
          </p>
        </div>
        <div class="settings-view__actions">
          <AppButton variant="secondary" :disabled="isLoadingIncompleteIngredients" @click="loadIncompleteIngredients">
            Actualiser
          </AppButton>
          <AppButton
            :disabled="isLoadingIncompleteIngredients || isRunningEnrichmentBatch || !hasIncompleteIngredients"
            @click="enrichIncompleteIngredients"
          >
            {{ isRunningEnrichmentBatch ? 'Enrichissement…' : 'Enrichir les manquants' }}
          </AppButton>
        </div>
      </article>

      <article class="settings-view__maintenance-card">
        <div>
          <h2>Fusion des doublons</h2>
          <p>{{ duplicateGroups?.length ?? 0 }} groupe(s) détecté(s)</p>
        </div>
        <div v-if="duplicateGroups?.length" class="settings-view__dedupe">
          <div v-for="group in duplicateGroups" :key="group.normalized_name" class="settings-view__dedupe-row">
            <div class="settings-view__dedupe-heading">
              <strong>{{ group.normalized_name }}</strong>
              <span>Choisissez explicitement la fiche à conserver. Ouvrez une fiche pour comparer son contenu.</span>
            </div>
            <div class="settings-view__dedupe-options" role="radiogroup" :aria-label="`Fiche ${group.normalized_name} à conserver`">
              <article
                v-for="item in group.items"
                :key="item.uuid"
                class="settings-view__dedupe-option"
                :class="{ 'settings-view__dedupe-option--selected': duplicateTargets[group.normalized_name] === item.uuid }"
              >
                <IngredientCard
                  :name="item.name"
                  action-label="Ouvrir la fiche"
                  @click="openDuplicateIngredient(item)"
                />
                <label>
                  <input v-model="duplicateTargets[group.normalized_name]" type="radio" :value="item.uuid" />
                  <span>Conserver cette fiche</span>
                  <small>{{ item.uuid.slice(0, 8) }}</small>
                </label>
              </article>
            </div>
            <AppButton
              :disabled="isMerging || !duplicateTargets[group.normalized_name]"
              @click="mergeDuplicateGroup(group)"
            >
              {{ duplicateTargetName(group) ? `Fusionner vers ${duplicateTargetName(group)}` : 'Sélectionnez la fiche à conserver' }}
            </AppButton>
          </div>
        </div>
      </article>
    </section>
  </main>
</template>

<style scoped>
.settings-view {
  max-width: var(--page-max-width);
  margin: 0 auto;
  padding: clamp(26px, 4vw, 52px) var(--page-gutter) 72px;
}

.settings-view__editor {
  display: grid;
  gap: 8px;
  grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
  align-items: end;
  padding: 20px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  background: var(--color-surface);
  box-shadow: var(--shadow-sm);
  margin-bottom: 18px;
}

.settings-view__field {
  display: grid;
  gap: 8px;
  color: var(--color-text-secondary);
  font-size: 0.86rem;
  font-weight: 600;
}

.settings-view__field select {
  min-height: 44px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface);
  color: var(--color-text-primary);
  font: inherit;
  padding: 8px 10px;
}

.settings-view__identity {
  min-width: 0;
  display: grid;
  gap: 2px;
}

.settings-view__identity strong {
  overflow: hidden;
  color: var(--color-text-primary);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.settings-view__identity small,
.settings-view__order {
  color: var(--color-text-tertiary);
  font-size: 0.78rem;
}

.settings-view__row-actions {
  display: flex;
  justify-content: flex-end;
}

.settings-view__list :deep(.resource-row) {
  box-shadow: var(--shadow-sm);
}

.settings-view__actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 8px;
}

.settings-view__error,
.settings-view__success {
  margin: 0;
  padding: 14px;
  background: var(--color-surface);
}

.settings-view__error {
  margin-bottom: 12px;
  border-radius: var(--radius-md);
  color: var(--color-danger);
  font-weight: 650;
}

.settings-view__error--neutral {
  color: var(--color-text-secondary);
}

.settings-view__success {
  margin-bottom: 12px;
  border-radius: var(--radius-md);
  color: var(--color-success, #25733a);
  font-weight: 650;
}

.settings-view__maintenance {
  display: grid;
  gap: 16px;
}

.settings-view__maintenance-card {
  display: grid;
  gap: 14px;
  padding: 20px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  background: var(--color-surface);
  box-shadow: var(--shadow-sm);
}

.settings-view__maintenance-card h2,
.settings-view__maintenance-card p {
  margin: 0;
}

.settings-view__maintenance-card h2 {
  color: var(--color-text-primary);
  font-size: 1rem;
}

.settings-view__maintenance-card p {
  margin-top: 4px;
  color: var(--color-text-secondary);
  font-size: 0.9rem;
  font-weight: 650;
}

.settings-view__dedupe {
  display: grid;
  gap: 14px;
}

.settings-view__dedupe-row {
  display: grid;
  gap: 14px;
  padding: 16px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-accent-softer);
}

.settings-view__dedupe-heading {
  display: grid;
  gap: 4px;
}

.settings-view__dedupe-heading strong {
  color: var(--color-text-primary);
  font-size: 1rem;
}

.settings-view__dedupe-heading span {
  color: var(--color-text-secondary);
  font-size: 0.86rem;
  line-height: 1.45;
}

.settings-view__dedupe-options {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.settings-view__dedupe-option {
  min-width: 0;
  display: grid;
  gap: 8px;
  padding: 8px;
  border: 2px solid transparent;
  border-radius: var(--radius-lg);
  background: var(--color-surface);
  transition: border-color var(--transition-base), box-shadow var(--transition-base);
}

.settings-view__dedupe-option--selected {
  border-color: var(--color-primary);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--color-primary) 13%, transparent);
}

.settings-view__dedupe-option label {
  min-height: 44px;
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 9px 10px;
  border-radius: var(--radius-md);
  background: var(--color-accent-soft);
  color: var(--color-primary-dark);
  cursor: pointer;
  font-size: 0.82rem;
  font-weight: 750;
}

.settings-view__dedupe-option input {
  width: 18px;
  height: 18px;
  accent-color: var(--color-primary);
}

.settings-view__dedupe-option small {
  overflow: hidden;
  margin-left: auto;
  color: var(--color-text-tertiary);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  text-overflow: ellipsis;
  white-space: nowrap;
}

@media (max-width: 900px) {
  .settings-view {
    padding: 22px 12px 52px;
  }

  .settings-view__list :deep(.resource-row) {
    grid-template-columns: minmax(0, 1fr) auto !important;
  }

  .settings-view__list :deep(.resource-row > :nth-child(2)),
  .settings-view__list :deep(.resource-row > :nth-child(3)) {
    grid-column: 1;
  }

  .settings-view__row-actions {
    grid-column: 2 !important;
    grid-row: 1;
  }

  .settings-view__actions {
    justify-content: stretch;
  }

  .settings-view__actions > * {
    flex: 1;
  }
}

@media (max-width: 440px) {
  .settings-view__dedupe-row {
    padding: 10px;
  }

  .settings-view__dedupe-options {
    gap: 8px;
  }

  .settings-view__dedupe-option {
    padding: 5px;
  }

  .settings-view__dedupe-option label {
    align-items: flex-start;
    flex-direction: column;
  }

  .settings-view__dedupe-option small {
    width: 100%;
    margin-left: 0;
  }
}
</style>
