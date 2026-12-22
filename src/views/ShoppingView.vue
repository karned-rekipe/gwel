<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import ScreenWakeLockButton from '@/components/molecules/ScreenWakeLockButton.vue'
import { ingredientService } from '@/services/ingredientService'
import { mealPlannerService } from '@/services/mealPlannerService'
import { shoppingService } from '@/services/shoppingService'
import { useHouseholdMembersStore } from '@/stores/householdMembersStore'
import type { MealItem, MealPlanRead, MealSlot } from '@/types/mealPlan'
import type { ShoppingItem, ShoppingItemPatch, ShoppingList, ShoppingSourceLine, ShoppingWarning, Supplier } from '@/types/shopping'
import { isoDateFromDate } from '@/utils/localDate'
import { formatFrenchDecimal } from '@/utils/numberFormat'

type EditMode = 'view' | 'quantities' | 'suppliers'
type GroupingMode = 'supplier' | 'rayon'
type SupplierEditRole = 'primary' | 'secondary'

interface ShoppingSubGroup {
  key: string
  label: string
  items: ShoppingItem[]
}

interface ShoppingDisplayGroup {
  key: string
  label: string
  subGroups: ShoppingSubGroup[]
}

interface SourceContext {
  planName: string
  slot: MealSlot
  item: MealItem
}

interface SourceBreakdownLine {
  key: string
  line: ShoppingSourceLine
  context: SourceContext | null
  sourceLabel: string
  headcount: number | null
  baseQuantity: number | null
  factor: number
}

const INITIAL_LIST_BATCH_SIZE = 10
const LIST_BATCH_INCREMENT = 10

const lists = ref<ShoppingList[]>([])
const visibleListLimit = ref(INITIAL_LIST_BATCH_SIZE)
const listTotal = ref(0)
const listLoading = ref(false)
const listLoadingMore = ref(false)
const suppliers = ref<Supplier[]>([])
const current = ref<ShoppingList | null>(null)
const currentEtag = ref('')
const loading = ref(false)
const actionError = ref<string | null>(null)
const actionSuccess = ref<string | null>(null)
const groupingMode = ref<GroupingMode>('supplier')
const collapsedGroupKeys = ref<string[]>([])
const editMode = ref<EditMode>('view')
const quantityDrafts = ref<Record<string, string>>({})
const savingQuantities = ref(false)
const selectedSupplierItemUuids = ref<string[]>([])
const savingSuppliers = ref(false)
const mealPlansByUuid = ref<Record<string, MealPlanRead>>({})
const selectedSourceItem = ref<ShoppingItem | null>(null)
const loadingSourceDetails = ref(false)
const sourceDetailsError = ref<string | null>(null)
const createListModalOpen = ref(false)
const createListSubmitting = ref(false)
const householdMembersStore = useHouseholdMembersStore()

const supplierEditForm = reactive({
  supplierUuid: '',
  role: 'primary' as SupplierEditRole,
})

const defaultCreateListPeriod = (): { dateStart: string; dateEnd: string } => {
  const today = isoDateFromDate(new Date())
  return {
    dateStart: today,
    dateEnd: today,
  }
}

const initialCreateListPeriod = defaultCreateListPeriod()
const createListForm = reactive({
  dateStart: initialCreateListPeriod.dateStart,
  dateEnd: initialCreateListPeriod.dateEnd,
  name: '',
})

const checkedCount = computed(() => current.value?.items.filter((item) => item.checked).length ?? 0)
const totalCount = computed(() => current.value?.items.length ?? 0)
const selectedListUuid = computed(() => current.value?.uuid ?? '')
const listSortDate = (list: ShoppingList): string => list.period_start ?? list.created_at
const compareShoppingListsByStartDateDesc = (a: ShoppingList, b: ShoppingList): number => {
  const byStartDate = listSortDate(b).localeCompare(listSortDate(a))
  if (byStartDate !== 0) return byStartDate
  return b.created_at.localeCompare(a.created_at)
}
const sortedLists = computed(() => [...lists.value].sort(compareShoppingListsByStartDateDesc))
const displayedLists = computed(() => sortedLists.value.slice(0, visibleListLimit.value))
const displayedListCount = computed(() => displayedLists.value.length)
const hasMoreLists = computed(() => displayedListCount.value < listTotal.value)
const mobileListOptions = computed(() => displayedLists.value)
const quantityEditMode = computed(() => editMode.value === 'quantities')
const supplierEditMode = computed(() => editMode.value === 'suppliers')
const isEditMode = computed(() => editMode.value !== 'view')
const currentStatusLabel = computed(() => {
  const labels: Record<string, string> = {
    draft: 'Brouillon',
    to_check: 'À vérifier',
    validated: 'Prête',
    in_progress: 'En cours',
    done: 'Terminée',
  }
  return labels[current.value?.status ?? ''] ?? current.value?.status ?? ''
})

const supplierByUuid = computed(() => {
  const entries = suppliers.value.map((supplier) => [supplier.uuid, supplier] as const)
  return new Map(entries)
})

const sortedSuppliers = computed(() =>
  [...suppliers.value].sort((left, right) => left.name.localeCompare(right.name, 'fr', { sensitivity: 'base' })),
)

const supplierName = (uuid: string | null | undefined): string => {
  if (!uuid) return 'Fournisseur non défini'
  return supplierByUuid.value.get(uuid)?.name ?? 'Fournisseur inconnu'
}

const mealSlotLabels: Record<string, string> = {
  breakfast: 'Petit-déjeuner',
  lunch: 'Déjeuner',
  dinner: 'Dîner',
  gouter: 'Goûter',
  goûter: 'Goûter',
  snack: 'Goûter',
}

const mealSlotLabel = (code: string | null | undefined): string => {
  if (!code) return 'Repas non renseigné'
  return mealSlotLabels[code] ?? code
}

const clearActionMessages = (): void => {
  actionError.value = null
  actionSuccess.value = null
}

const formatQuantity = (item: ShoppingItem): string => {
  if (item.quantity === null || item.quantity === undefined) return ''
  const value = formatFrenchDecimal(item.quantity)
  return `${value}${item.unit ? ` ${item.unit}` : ''}`
}

const formatQuantityForInput = (value: number | null | undefined): string => {
  if (value === null || value === undefined) return ''
  return value.toFixed(1)
}

const normalizeQuantity = (value: number | null | undefined): number | null => {
  if (value === null || value === undefined) return null
  return Math.round(value * 10) / 10
}

const isZeroQuantity = (item: ShoppingItem): boolean => normalizeQuantity(item.quantity) === 0

const displayedItems = computed(() => {
  const items = current.value?.items ?? []
  return isEditMode.value ? items : items.filter((item) => !isZeroQuantity(item))
})

const groupKey = (item: ShoppingItem, mode: GroupingMode): string => {
  if (mode === 'supplier') return item.supplier_uuid || 'none'
  return item.rayon || 'none'
}

const groupLabel = (item: ShoppingItem, mode: GroupingMode): string => {
  if (mode === 'supplier') return supplierName(item.supplier_uuid)
  return item.rayon || 'Sans rayon'
}

const oppositeGroupingMode = (mode: GroupingMode): GroupingMode => (mode === 'supplier' ? 'rayon' : 'supplier')

const collapseKey = (groupKey: string): string => `${groupingMode.value}:${groupKey}`

const isGroupCollapsed = (groupKey: string): boolean => collapsedGroupKeys.value.includes(collapseKey(groupKey))

const toggleGroupCollapsed = (groupKey: string): void => {
  const key = collapseKey(groupKey)
  collapsedGroupKeys.value = collapsedGroupKeys.value.includes(key)
    ? collapsedGroupKeys.value.filter((candidate) => candidate !== key)
    : [...collapsedGroupKeys.value, key]
}

const groupedItems = computed<ShoppingDisplayGroup[]>(() => {
  const groups = new Map<string, { label: string; subGroups: Map<string, ShoppingSubGroup> }>()
  const secondaryMode = oppositeGroupingMode(groupingMode.value)

  for (const item of displayedItems.value) {
    const primaryKey = groupKey(item, groupingMode.value)
    const secondaryKey = groupKey(item, secondaryMode)

    if (!groups.has(primaryKey)) {
      groups.set(primaryKey, { label: groupLabel(item, groupingMode.value), subGroups: new Map() })
    }

    const group = groups.get(primaryKey)
    if (!group?.subGroups.has(secondaryKey)) {
      group?.subGroups.set(secondaryKey, {
        key: secondaryKey,
        label: groupLabel(item, secondaryMode),
        items: [],
      })
    }
    group?.subGroups.get(secondaryKey)?.items.push(item)
  }

  return Array.from(groups.entries())
    .map(([key, group]) => ({
      key,
      label: group.label,
      subGroups: Array.from(group.subGroups.values())
        .map((subGroup) => ({
          ...subGroup,
          items: [...subGroup.items].sort((a, b) => a.name.localeCompare(b.name, 'fr')),
        }))
        .sort((a, b) => a.label.localeCompare(b.label, 'fr')),
    }))
    .sort((a, b) => a.label.localeCompare(b.label, 'fr'))
})

const sourceContextByItemUuid = computed(() => {
  const contextByUuid = new Map<string, SourceContext>()

  for (const mealPlan of Object.values(mealPlansByUuid.value)) {
    for (const slot of mealPlan.slots) {
      for (const item of slot.items) {
        contextByUuid.set(item.uuid, {
          planName: mealPlan.name,
          slot,
          item,
        })
      }
    }
  }

  return contextByUuid
})

const selectedSourceBreakdown = computed<SourceBreakdownLine[]>(() => {
  const item = selectedSourceItem.value
  if (!item) return []

  return item.lines.map((line, index) => {
    const context = sourceContextByItemUuid.value.get(line.source_uuid) ?? null
    const headcount = line.headcount ?? context?.item.headcount ?? context?.slot.headcount ?? null
    const sourceLabel = sourceLabelForLine(line, context)

    return {
      key: `${line.occurrence_uuid ?? line.source_uuid}-${line.slot_date ?? 'date'}-${line.slot_code ?? 'slot'}-${index}`,
      line,
      context,
      sourceLabel,
      headcount,
      baseQuantity: line.unit_quantity
        ?? (line.scale_factor > 0 ? line.scaled_quantity / line.scale_factor : null),
      factor: line.unit_quantity !== null
        && line.unit_quantity !== undefined
        && line.occurrence_count !== null
        && line.occurrence_count !== undefined
        ? line.occurrence_count
        : line.scale_factor,
    }
  })
})

const selectedSourceLinesTotal = computed(() => {
  const item = selectedSourceItem.value
  if (!item) return null
  return item.lines.reduce((total, line) => total + line.scaled_quantity, 0)
})

const fullDateFormatter = new Intl.DateTimeFormat('fr-FR', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
})

const weekdayDayFormatter = new Intl.DateTimeFormat('fr-FR', {
  weekday: 'long',
  day: 'numeric',
})

const weekdayDayMonthFormatter = new Intl.DateTimeFormat('fr-FR', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
})

const monthYearFormatter = new Intl.DateTimeFormat('fr-FR', {
  month: 'long',
  year: 'numeric',
})

const yearFormatter = new Intl.DateTimeFormat('fr-FR', {
  year: 'numeric',
})

const parseIsoDate = (value: string): Date | null => {
  const [year, month, day] = value.split('-').map(Number)
  if (!year || !month || !day) return null

  const date = new Date(year, month - 1, day)
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    return null
  }
  return date
}

const formatListPeriod = (list: ShoppingList): string => {
  if (list.period_start && list.period_end) {
    const start = parseIsoDate(list.period_start)
    const end = parseIsoDate(list.period_end)
    if (!start || !end) return `${list.period_start} -> ${list.period_end}`

    if (list.period_start === list.period_end) {
      return `le ${fullDateFormatter.format(start)}`
    }

    if (start.getFullYear() === end.getFullYear() && start.getMonth() === end.getMonth()) {
      return `du ${weekdayDayFormatter.format(start)} au ${weekdayDayFormatter.format(end)} ${monthYearFormatter.format(end)}`
    }

    if (start.getFullYear() === end.getFullYear()) {
      return `du ${weekdayDayMonthFormatter.format(start)} au ${weekdayDayMonthFormatter.format(end)} ${yearFormatter.format(end)}`
    }

    return `du ${fullDateFormatter.format(start)} au ${fullDateFormatter.format(end)}`
  }
  return 'Liste libre'
}

const formatAmount = (value: number | null | undefined, unit: string | null | undefined): string => {
  if (value === null || value === undefined) return '—'
  return `${formatFrenchDecimal(value, 1)}${unit ? ` ${unit}` : ''}`
}

const routineLabelForWarning = (warning: ShoppingWarning): string | null => {
  if (!warning.routine_uuid) return null
  for (const item of current.value?.items ?? []) {
    const line = item.lines.find((candidate) => candidate.routine_uuid === warning.routine_uuid)
    if (line) return line.routine_label || warning.routine_uuid
  }
  return warning.routine_uuid
}

const warningLabel = (warning: ShoppingWarning): string => {
  const details = warning.details
  if (warning.code === 'unit_mismatch') {
    return `Conversion à vérifier${details ? ` · ${details.split(' vs ').join(' / ')}` : ''}`
  }
  if (warning.code === 'empty_projection') return 'Aucun ingrédient trouvé pour cette période'
  if (warning.code === 'missing_quantity' || warning.code === 'missing_unit') {
    const subject = warning.code === 'missing_quantity' ? 'Quantité' : 'Unité'
    const ingredient = current.value?.items.find(
      (item) => item.ingredient_uuid === warning.ingredient_uuid,
    )?.name ?? warning.ingredient_uuid ?? 'Ingrédient'
    const member = householdMembersStore.members.find(
      (candidate) => candidate.uuid === warning.member_id,
    )?.name ?? warning.member_id
    const routine = routineLabelForWarning(warning)
    const context = [ingredient, member, routine].filter(Boolean).join(' · ')
    return `${subject} d’habitude à vérifier${context ? ` · ${context}` : ''}${details ? ` · ${details}` : ''}`
  }
  return `${warning.code}${details ? ` · ${details}` : ''}`
}

const formatSourceDate = (value: string | null | undefined): string => {
  if (!value) return 'Date non renseignée'
  const [year, month, day] = value.split('-').map(Number)
  if (!year || !month || !day) return value
  return new Date(year, month - 1, day).toLocaleDateString('fr-FR', {
    weekday: 'short',
    day: '2-digit',
    month: '2-digit',
  })
}

const sourceLabelForLine = (line: ShoppingSourceLine, context: SourceContext | null): string => {
  if (line.source_type === 'member_routine') {
    const memberName = householdMembersStore.members.find((member) => member.uuid === line.member_id)?.name
    return [line.routine_label || 'Habitude du foyer', memberName ?? line.member_id].filter(Boolean).join(' · ')
  }
  if (context?.item.item_type === 'recipe') {
    return context.item.recipe_snapshot?.title ?? 'Recette sans nom'
  }
  if (context?.item.item_type === 'ingredient') {
    return context.item.ingredient_name ?? 'Ingrédient planifié'
  }
  if (line.source_type === 'recipe') return 'Recette'
  if (line.source_type === 'ingredient') return 'Ingrédient planifié'
  return line.source_type || 'Source inconnue'
}

const buildQuantityDrafts = (items: ShoppingItem[]): Record<string, string> =>
  Object.fromEntries(items.map((item) => [item.uuid, formatQuantityForInput(item.quantity)]))

const resetSupplierEditMode = (): void => {
  selectedSupplierItemUuids.value = []
  supplierEditForm.supplierUuid = ''
  supplierEditForm.role = 'primary'
}

const resetEditMode = (): void => {
  editMode.value = 'view'
  quantityDrafts.value = {}
  resetSupplierEditMode()
}

const setCurrent = (payload: ShoppingList, etag: string): void => {
  current.value = payload
  currentEtag.value = etag
  if (quantityEditMode.value) {
    quantityDrafts.value = buildQuantityDrafts(payload.items)
  }
}

const applyItemChanges = (list: ShoppingList, itemUuid: string, changes: ShoppingItemPatch): ShoppingList => ({
  ...list,
  items: list.items.map((candidate) => (candidate.uuid === itemUuid ? { ...candidate, ...changes } : candidate)),
})

const reloadCurrentList = async (uuid: string): Promise<{ payload: ShoppingList; etag: string }> => {
  const result = await shoppingService.get(uuid)
  setCurrent(result.payload, result.etag)
  return result
}

const loadSuppliers = async (): Promise<void> => {
  const response = await shoppingService.listSuppliers({ per_page: 100 })
  suppliers.value = response.data
}

const sourceMealPlanUuids = (list: ShoppingList): string[] =>
  Array.from(new Set([list.meal_plan_uuid, ...list.source_meal_plan_uuids].filter((uuid): uuid is string => Boolean(uuid))))

const loadSourceMealPlans = async (list: ShoppingList): Promise<void> => {
  const missingUuids = sourceMealPlanUuids(list).filter((uuid) => !mealPlansByUuid.value[uuid])
  if (!missingUuids.length) return

  const loadedPlans = await Promise.all(missingUuids.map(async (uuid) => {
    const response = await mealPlannerService.get(uuid)
    if (!response.payload.data) {
      throw new Error('Planning source indisponible.')
    }
    return response.payload.data
  }))

  mealPlansByUuid.value = {
    ...mealPlansByUuid.value,
    ...Object.fromEntries(loadedPlans.map((plan) => [plan.uuid, plan])),
  }
}

const loadLists = async (reset = false): Promise<void> => {
  if (reset) {
    visibleListLimit.value = INITIAL_LIST_BATCH_SIZE
    listTotal.value = 0
    lists.value = []
  }

  listLoading.value = reset
  listLoadingMore.value = !reset
  try {
    const response = await shoppingService.list({ page: 1, per_page: visibleListLimit.value })
    lists.value = response.data
    listTotal.value = response.pagination.total
  } finally {
    listLoading.value = false
    listLoadingMore.value = false
  }
}

const loadMoreLists = async (): Promise<void> => {
  if (!hasMoreLists.value || listLoading.value || listLoadingMore.value) return
  const previousLimit = visibleListLimit.value
  visibleListLimit.value = Math.min(listTotal.value, visibleListLimit.value + LIST_BATCH_INCREMENT)
  clearActionMessages()
  try {
    await loadLists()
  } catch (err) {
    visibleListLimit.value = previousLimit
    actionError.value = err instanceof Error ? err.message : 'Chargement des listes impossible.'
  }
}

const selectList = async (uuid: string): Promise<void> => {
  if (!uuid) return
  clearActionMessages()
  resetEditMode()
  closeSourceDetails()
  try {
    const result = await shoppingService.get(uuid)
    setCurrent(result.payload, result.etag)
  } catch (err) {
    actionError.value = err instanceof Error ? err.message : 'Liste indisponible.'
  }
}

const selectListFromEvent = (event: Event): void => {
  const uuid = (event.target as HTMLSelectElement).value
  void selectList(uuid)
}

const resetCreateListForm = (): void => {
  const period = defaultCreateListPeriod()
  createListForm.dateStart = period.dateStart
  createListForm.dateEnd = period.dateEnd
  createListForm.name = ''
}

const openCreateListModal = (): void => {
  clearActionMessages()
  closeSourceDetails()
  resetCreateListForm()
  createListModalOpen.value = true
}

const closeCreateListModal = (): void => {
  if (createListSubmitting.value) return
  createListModalOpen.value = false
}

const generateList = async (): Promise<void> => {
  if (!createListForm.dateStart || !createListForm.dateEnd || createListSubmitting.value) return
  createListSubmitting.value = true
  clearActionMessages()
  try {
    const result = await shoppingService.generateFromPeriod({
      date_start: createListForm.dateStart,
      date_end: createListForm.dateEnd,
      name: createListForm.name.trim() || null,
    })
    resetEditMode()
    closeSourceDetails()
    setCurrent(result.payload, result.etag)
    createListModalOpen.value = false
    resetCreateListForm()
    try {
      await loadLists(true)
    } catch (refreshErr) {
      actionError.value =
        refreshErr instanceof Error
          ? `Liste créée, mais rafraîchissement impossible : ${refreshErr.message}`
          : 'Liste créée, mais rafraîchissement impossible.'
    }
  } catch (err) {
    actionError.value = err instanceof Error ? err.message : 'Génération impossible.'
  } finally {
    createListSubmitting.value = false
  }
}

const patchItem = async (item: ShoppingItem, changes: ShoppingItemPatch): Promise<boolean> => {
  if (!current.value) return false
  clearActionMessages()
  const previous = current.value
  current.value = applyItemChanges(previous, item.uuid, changes)
  try {
    const result = await shoppingService.patchItem(previous.uuid, item.uuid, currentEtag.value, changes)
    setCurrent(result.payload, result.etag)
    return true
  } catch (err) {
    try {
      const refreshed = await reloadCurrentList(previous.uuid)
      if (!refreshed.payload.items.some((candidate) => candidate.uuid === item.uuid)) {
        throw err
      }
      current.value = applyItemChanges(refreshed.payload, item.uuid, changes)
      const result = await shoppingService.patchItem(refreshed.payload.uuid, item.uuid, refreshed.etag, changes)
      setCurrent(result.payload, result.etag)
      return true
    } catch (retryErr) {
      current.value = previous
      actionError.value = retryErr instanceof Error ? retryErr.message : 'Modification impossible.'
      return false
    }
  }
}

const isInteractiveShoppingLineTarget = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement && Boolean(target.closest('button, input, select, textarea, a'))

const canToggleShoppingLine = (): boolean => !quantityEditMode.value && !supplierEditMode.value

const toggleShoppingItemChecked = (item: ShoppingItem): void => {
  if (!canToggleShoppingLine()) return
  void patchItem(item, { checked: !item.checked })
}

const toggleShoppingItemCheckedFromLine = (event: MouseEvent, item: ShoppingItem): void => {
  if (isInteractiveShoppingLineTarget(event.target)) return
  toggleShoppingItemChecked(item)
}

const isShoppingLineToggleKey = (key: string): boolean => key === 'Enter' || key === ' '

const handleShoppingLineKeydown = (event: KeyboardEvent, item: ShoppingItem): void => {
  if (!isShoppingLineToggleKey(event.key)) return
  if (isInteractiveShoppingLineTarget(event.target) || !canToggleShoppingLine()) return
  event.preventDefault()
  if (event.repeat || event.key !== 'Enter') return
  toggleShoppingItemChecked(item)
}

const handleShoppingLineKeyup = (event: KeyboardEvent, item: ShoppingItem): void => {
  if (event.key !== ' ') return
  if (isInteractiveShoppingLineTarget(event.target) || !canToggleShoppingLine()) return
  event.preventDefault()
  toggleShoppingItemChecked(item)
}

const openSourceDetails = async (item: ShoppingItem): Promise<void> => {
  closeCreateListModal()
  selectedSourceItem.value = item
  sourceDetailsError.value = null
  if (!current.value) return

  loadingSourceDetails.value = true
  try {
    await loadSourceMealPlans(current.value)
  } catch (err) {
    sourceDetailsError.value = err instanceof Error ? err.message : 'Chargement des sources impossible.'
  } finally {
    loadingSourceDetails.value = false
  }
}

const closeSourceDetails = (): void => {
  selectedSourceItem.value = null
  sourceDetailsError.value = null
  loadingSourceDetails.value = false
}

const parseQuantity = (value: string): number | null => {
  const trimmed = value.trim()
  if (!trimmed) return null
  const parsed = Number(trimmed.replace(',', '.'))
  if (Number.isNaN(parsed) || parsed < 0) {
    throw new Error('Quantité invalide.')
  }
  return Math.round(parsed * 10) / 10
}

const startQuantityEditMode = (): void => {
  quantityDrafts.value = buildQuantityDrafts(current.value?.items ?? [])
  resetSupplierEditMode()
  editMode.value = 'quantities'
  clearActionMessages()
}

const cancelQuantityEditMode = (): void => {
  editMode.value = 'view'
  quantityDrafts.value = {}
  clearActionMessages()
}

const saveQuantities = async (): Promise<void> => {
  if (!current.value) return
  clearActionMessages()
  savingQuantities.value = true

  try {
    const changes = current.value.items
      .map((item) => ({
        item,
        quantity: parseQuantity(quantityDrafts.value[item.uuid] ?? ''),
      }))
      .filter(({ item, quantity }) => normalizeQuantity(item.quantity) !== quantity)

    for (const { item, quantity } of changes) {
      const latestItem = current.value?.items.find((candidate) => candidate.uuid === item.uuid) ?? item
      const updated = await patchItem(latestItem, { quantity })
      if (!updated) {
        throw new Error(actionError.value ?? 'Modification impossible.')
      }
    }

    cancelQuantityEditMode()
  } catch (err) {
    actionError.value = err instanceof Error ? err.message : 'Quantité invalide.'
  } finally {
    savingQuantities.value = false
  }
}

const isSupplierItemSelected = (uuid: string): boolean => selectedSupplierItemUuids.value.includes(uuid)

const toggleSupplierItem = (uuid: string, selected: boolean): void => {
  selectedSupplierItemUuids.value = selected
    ? Array.from(new Set([...selectedSupplierItemUuids.value, uuid]))
    : selectedSupplierItemUuids.value.filter((candidate) => candidate !== uuid)
}

const startSupplierEditMode = (): void => {
  quantityDrafts.value = {}
  resetSupplierEditMode()
  editMode.value = 'suppliers'
  clearActionMessages()
}

const cancelSupplierEditMode = (): void => {
  editMode.value = 'view'
  resetSupplierEditMode()
  clearActionMessages()
}

const saveSupplierAssignments = async (): Promise<void> => {
  if (!current.value) return
  actionSuccess.value = null
  if (!supplierEditForm.supplierUuid) {
    actionError.value = 'Choisissez un fournisseur.'
    return
  }
  if (selectedSupplierItemUuids.value.length === 0) {
    actionError.value = 'Sélectionnez au moins un ingrédient.'
    return
  }

  const selectedItems = current.value.items.filter((item) => selectedSupplierItemUuids.value.includes(item.uuid))
  const missingIngredientSource = selectedItems.find((item) => !item.ingredient_uuid)
  if (missingIngredientSource) {
    actionError.value = `Impossible de modifier ${missingIngredientSource.name} : aucun ingrédient source associé.`
    return
  }

  actionError.value = null
  savingSuppliers.value = true

  try {
    for (const item of selectedItems) {
      const ingredientUuid = item.ingredient_uuid
      if (!ingredientUuid) continue

      const ingredient = await ingredientService.getByUuid(ingredientUuid)
      const secondarySupplierUuids = new Set(ingredient.secondary_supplier_uuids ?? [])

      if (supplierEditForm.role === 'primary') {
        secondarySupplierUuids.delete(supplierEditForm.supplierUuid)
        const nextSecondarySupplierUuids = Array.from(secondarySupplierUuids)
        await ingredientService.update(ingredientUuid, {
          main_supplier_uuid: supplierEditForm.supplierUuid,
          secondary_supplier_uuids: nextSecondarySupplierUuids,
        })

        const latestItem = current.value?.items.find((candidate) => candidate.uuid === item.uuid) ?? item
        const updated = await patchItem(latestItem, { supplier_uuid: supplierEditForm.supplierUuid })
        if (!updated) {
          throw new Error(actionError.value ?? 'Modification impossible.')
        }
      } else {
        if (ingredient.main_supplier_uuid !== supplierEditForm.supplierUuid) {
          secondarySupplierUuids.add(supplierEditForm.supplierUuid)
        }
        const nextSecondarySupplierUuids = Array.from(secondarySupplierUuids).filter(
          (uuid) => uuid !== ingredient.main_supplier_uuid,
        )
        await ingredientService.update(ingredientUuid, {
          secondary_supplier_uuids: nextSecondarySupplierUuids,
        })
      }
    }

    selectedSupplierItemUuids.value = []
    actionSuccess.value = `${selectedItems.length} ingrédient${selectedItems.length > 1 ? 's' : ''} mis à jour.`
  } catch (err) {
    actionError.value = err instanceof Error ? err.message : 'Modification fournisseur impossible.'
  } finally {
    savingSuppliers.value = false
  }
}

onMounted(async () => {
  void householdMembersStore.fetchMembers()
  loading.value = true
  try {
    const [, listResult] = await Promise.allSettled([loadSuppliers(), loadLists(true)])
    if (listResult.status === 'rejected') {
      throw listResult.reason
    }
    if (!current.value && mobileListOptions.value[0]) {
      const firstPopulatedList = mobileListOptions.value.find((list) => list.items.length > 0)
      await selectList((firstPopulatedList ?? mobileListOptions.value[0]).uuid)
    }
  } catch (err) {
    actionError.value = err instanceof Error ? err.message : 'Chargement impossible.'
  } finally {
    loading.value = false
  }
})
</script>

<template>
  <main class="shopping-page">
    <header class="shopping-page__header">
      <div class="shopping-page__intro">
        <div class="shopping-page__title-row">
          <h1>Listes des courses</h1>
          <ScreenWakeLockButton show-label />
        </div>
      </div>
      <div v-if="current" class="shopping-page__summary" aria-live="polite">
        <span class="shopping-page__summary-icon" aria-hidden="true">✓</span>
        <div>
          <strong>{{ checkedCount }}<small>/{{ totalCount }}</small></strong>
          <span>{{ currentStatusLabel }} · articles cochés</span>
        </div>
      </div>
    </header>

    <p v-if="actionError" class="shopping-page__error">{{ actionError }}</p>
    <p v-if="actionSuccess" class="shopping-page__success">{{ actionSuccess }}</p>

    <section class="shopping-page__workbench">
      <section class="shopping-panel shopping-mobile-picker" aria-label="Sélection mobile de la liste de courses">
        <div class="shopping-mobile-picker__header">
          <label for="shopping-mobile-list">
            Liste de courses
            <select
              id="shopping-mobile-list"
              :value="selectedListUuid"
              :disabled="listLoading || mobileListOptions.length === 0"
              @change="selectListFromEvent"
            >
              <option v-if="mobileListOptions.length === 0" value="">Aucune liste disponible</option>
              <option v-for="list in mobileListOptions" :key="list.uuid" :value="list.uuid">
                {{ list.name }} - {{ formatListPeriod(list) }}
              </option>
            </select>
          </label>
          <button type="button" class="shopping-picker__new" @click="openCreateListModal">+ Nouvelle liste</button>
        </div>
        <p v-if="current" class="shopping-page__muted">
          {{ current.items.length }} item{{ current.items.length > 1 ? 's' : '' }} dans la liste sélectionnée
        </p>
        <div class="shopping-mobile-picker__footer">
          <span>{{ displayedListCount }}/{{ listTotal }}</span>
          <button
            v-if="hasMoreLists"
            type="button"
            class="shopping-picker__more"
            :disabled="listLoading || listLoadingMore"
            @click="loadMoreLists"
          >
            {{ listLoadingMore ? 'Chargement…' : 'Charger plus' }}
          </button>
        </div>
      </section>

      <aside class="shopping-page__side">
        <section class="shopping-panel shopping-picker" aria-label="Listes de courses récentes">
          <header class="shopping-panel__header shopping-panel__header--actions">
            <div>
              <h2>Listes récentes</h2>
              <span>{{ displayedListCount }}/{{ listTotal }}</span>
            </div>
            <button type="button" class="shopping-picker__new" @click="openCreateListModal">+ Nouvelle liste</button>
          </header>
          <p v-if="listLoading" class="shopping-page__muted">Chargement…</p>
          <p v-else-if="!displayedLists.length" class="shopping-page__muted">Aucune liste enregistrée.</p>
          <button
            v-for="list in displayedLists"
            :key="list.uuid"
            type="button"
            class="shopping-picker__item"
            :class="{ 'shopping-picker__item--active': selectedListUuid === list.uuid }"
            @click="selectList(list.uuid)"
          >
            <strong>{{ list.name }}</strong>
            <span>{{ formatListPeriod(list) }} · {{ list.status }} · {{ list.items.length }} item{{ list.items.length > 1 ? 's' : '' }}</span>
          </button>
          <div v-if="hasMoreLists" class="shopping-picker__sentinel">
            <button
              type="button"
              class="shopping-picker__more"
              :disabled="listLoading || listLoadingMore"
              @click="loadMoreLists"
            >
              {{ listLoadingMore ? 'Chargement…' : 'Charger plus' }}
            </button>
          </div>
        </section>

      </aside>

      <section v-if="current" class="shopping-page__list" aria-label="Items de courses">
        <header class="shopping-page__list-header">
          <div>
            <p class="shopping-page__section-kicker">Liste active</p>
            <h2>{{ current.name }}</h2>
            <p v-if="current.period_start && current.period_end">
              {{ formatListPeriod(current) }}
            </p>
          </div>
          <div class="shopping-page__list-actions">
            <div class="shopping-segmented" role="group" aria-label="Classement des courses">
              <button
                type="button"
                :class="{ 'shopping-segmented__button--active': groupingMode === 'supplier' }"
                @click="groupingMode = 'supplier'"
              >
                Fournisseur
              </button>
              <button
                type="button"
                :class="{ 'shopping-segmented__button--active': groupingMode === 'rayon' }"
                @click="groupingMode = 'rayon'"
              >
                Rayon
              </button>
            </div>
            <template v-if="editMode === 'view'">
              <button type="button" class="shopping-page__secondary" @click="startQuantityEditMode">
                Modifier quantités
              </button>
              <button type="button" class="shopping-page__secondary" @click="startSupplierEditMode">
                Modifier fournisseurs
              </button>
            </template>
            <template v-else-if="quantityEditMode">
              <button type="button" :disabled="savingQuantities" @click="saveQuantities">
                {{ savingQuantities ? 'Validation…' : 'Valider les quantités' }}
              </button>
              <button type="button" class="shopping-page__secondary" :disabled="savingQuantities" @click="cancelQuantityEditMode">
                Annuler
              </button>
            </template>
            <template v-else>
              <div class="shopping-supplier-edit" aria-label="Modification fournisseurs">
                <select v-model="supplierEditForm.supplierUuid" :disabled="savingSuppliers" aria-label="Fournisseur à appliquer">
                  <option value="">Fournisseur</option>
                  <option v-for="supplier in sortedSuppliers" :key="supplier.uuid" :value="supplier.uuid">
                    {{ supplier.name }}
                  </option>
                </select>
                <div class="shopping-segmented shopping-segmented--compact" role="group" aria-label="Type de fournisseur">
                  <button
                    type="button"
                    :class="{ 'shopping-segmented__button--active': supplierEditForm.role === 'primary' }"
                    :disabled="savingSuppliers"
                    @click="supplierEditForm.role = 'primary'"
                  >
                    Principal
                  </button>
                  <button
                    type="button"
                    :class="{ 'shopping-segmented__button--active': supplierEditForm.role === 'secondary' }"
                    :disabled="savingSuppliers"
                    @click="supplierEditForm.role = 'secondary'"
                  >
                    Secondaire
                  </button>
                </div>
                <span>{{ selectedSupplierItemUuids.length }}</span>
              </div>
              <button type="button" :disabled="savingSuppliers" @click="saveSupplierAssignments">
                {{ savingSuppliers ? 'Validation…' : 'Valider fournisseurs' }}
              </button>
              <button type="button" class="shopping-page__secondary" :disabled="savingSuppliers" @click="cancelSupplierEditMode">
                Annuler
              </button>
            </template>
            <span v-if="current.warnings.length" class="shopping-page__warning">
              {{ current.warnings.length }} alerte{{ current.warnings.length > 1 ? 's' : '' }}
            </span>
          </div>
        </header>

        <ul v-if="current.warnings.length" class="shopping-page__warnings">
          <li
            v-for="warning in current.warnings"
            :key="`${warning.code}-${warning.ingredient_uuid ?? 'global'}-${warning.member_id ?? 'member'}-${warning.routine_uuid ?? 'routine'}`"
          >
            <span aria-hidden="true">!</span>
            {{ warningLabel(warning) }}
          </li>
        </ul>

        <div v-if="groupedItems.length === 0" class="shopping-page__empty">Aucun item.</div>
        <section v-for="(group, groupIndex) in groupedItems" :key="group.key" class="shopping-group">
          <h3>
            <button
              type="button"
              class="shopping-group__toggle"
              :aria-expanded="!isGroupCollapsed(group.key)"
              :aria-controls="`shopping-group-${groupingMode}-${groupIndex}`"
              @click="toggleGroupCollapsed(group.key)"
            >
              <span>{{ group.label }}</span>
              <span
                class="shopping-group__toggle-icon"
                :class="{ 'shopping-group__toggle-icon--collapsed': isGroupCollapsed(group.key) }"
                aria-hidden="true"
              >⌄</span>
            </button>
          </h3>
          <div
            v-show="!isGroupCollapsed(group.key)"
            :id="`shopping-group-${groupingMode}-${groupIndex}`"
            class="shopping-group__content"
          >
            <section v-for="subGroup in group.subGroups" :key="`${group.key}-${subGroup.key}`" class="shopping-rayon">
              <h4>{{ subGroup.label }}</h4>
              <template v-for="item in subGroup.items" :key="item.uuid">
                <div
                  class="shopping-line"
                  :class="{
                    'shopping-line--checked': item.checked && !isEditMode,
                    'shopping-line--quantity-editing': quantityEditMode,
                    'shopping-line--supplier-editing': supplierEditMode,
                    'shopping-line--source-view': !quantityEditMode && !supplierEditMode,
                    'shopping-line--selected': supplierEditMode && isSupplierItemSelected(item.uuid),
                  }"
                  :role="!quantityEditMode && !supplierEditMode ? 'checkbox' : undefined"
                  :aria-checked="!quantityEditMode && !supplierEditMode ? item.checked : undefined"
                  :aria-label="!quantityEditMode && !supplierEditMode ? `Cocher ${item.name}` : undefined"
                  :tabindex="!quantityEditMode && !supplierEditMode ? 0 : undefined"
                  @click="toggleShoppingItemCheckedFromLine($event, item)"
                  @keydown="handleShoppingLineKeydown($event, item)"
                  @keyup="handleShoppingLineKeyup($event, item)"
                >
                  <input
                    v-if="supplierEditMode"
                    type="checkbox"
                    :checked="isSupplierItemSelected(item.uuid)"
                    :aria-label="`Sélectionner ${item.name}`"
                    @click.stop
                    @change="toggleSupplierItem(item.uuid, ($event.target as HTMLInputElement).checked)"
                  />
                  <input
                    v-else-if="!quantityEditMode"
                    type="checkbox"
                    :checked="item.checked"
                    :aria-label="`Cocher ${item.name}`"
                    @click.stop
                    @change="patchItem(item, { checked: ($event.target as HTMLInputElement).checked })"
                  />
                  <input
                    v-if="quantityEditMode"
                    v-model="quantityDrafts[item.uuid]"
                    class="shopping-line__quantity-input"
                    type="text"
                    inputmode="decimal"
                    :aria-label="`Quantité ${item.name}`"
                  />
                  <span v-if="quantityEditMode" class="shopping-line__unit">{{ item.unit || '—' }}</span>
                  <span v-else class="shopping-line__quantity">{{ formatQuantity(item) || '—' }}</span>
                  <span class="shopping-line__name">{{ item.name }}</span>
                  <span
                    v-if="!quantityEditMode && !supplierEditMode"
                    class="shopping-line__details-wrap"
                    @click.stop
                    @keydown.stop
                  >
                    <button
                      type="button"
                      class="shopping-line__details"
                      :disabled="item.lines.length === 0"
                      :aria-label="`Origine de ${item.name}`"
                      title="Origine"
                      @click="openSourceDetails(item)"
                    >
                      i
                    </button>
                  </span>
                </div>
              </template>
            </section>
          </div>
        </section>
      </section>

      <p v-else class="shopping-page__empty shopping-page__empty--panel">Sélectionnez ou générez une liste.</p>
    </section>

    <div
      v-if="createListModalOpen"
      class="shopping-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="shopping-create-list-title"
      @click.self="closeCreateListModal"
    >
      <section class="shopping-modal__panel shopping-modal__panel--narrow">
        <header class="shopping-modal__header">
          <div>
            <p class="shopping-modal__eyebrow">Nouvelle liste</p>
            <h2 id="shopping-create-list-title">Créer une liste de courses</h2>
            <p>Choisissez la période à convertir en liste magasin.</p>
          </div>
          <button type="button" class="shopping-modal__close" aria-label="Fermer" @click="closeCreateListModal">x</button>
        </header>

        <form class="shopping-modal__form" @submit.prevent="generateList">
          <div class="shopping-page__split">
            <label>
              Début
              <input v-model="createListForm.dateStart" type="date" required />
            </label>
            <label>
              Fin
              <input v-model="createListForm.dateEnd" type="date" required />
            </label>
          </div>
          <label>
            Nom
            <input v-model.trim="createListForm.name" type="text" placeholder="Courses semaine" />
          </label>
          <div class="shopping-modal__actions">
            <button type="button" class="shopping-page__secondary" :disabled="createListSubmitting" @click="closeCreateListModal">
              Annuler
            </button>
            <button type="submit" :disabled="createListSubmitting || !createListForm.dateStart || !createListForm.dateEnd">
              {{ createListSubmitting ? 'Création…' : 'Créer la liste' }}
            </button>
          </div>
        </form>
      </section>
    </div>

    <div
      v-if="selectedSourceItem"
      class="shopping-modal"
      role="dialog"
      aria-modal="true"
      :aria-label="`Origine de ${selectedSourceItem.name}`"
      @click.self="closeSourceDetails"
    >
      <section class="shopping-modal__panel">
        <header class="shopping-modal__header">
          <div>
            <p class="shopping-modal__eyebrow">Origine</p>
            <h2>{{ selectedSourceItem.name }}</h2>
            <p>Total liste : {{ formatAmount(selectedSourceItem.quantity, selectedSourceItem.unit) }}</p>
          </div>
          <button type="button" class="shopping-modal__close" aria-label="Fermer" @click="closeSourceDetails">x</button>
        </header>

        <p v-if="loadingSourceDetails" class="shopping-page__muted">Chargement des sources…</p>
        <p v-if="sourceDetailsError" class="shopping-page__error">{{ sourceDetailsError }}</p>
        <p v-if="!loadingSourceDetails && selectedSourceBreakdown.length === 0" class="shopping-page__muted">
          Aucune source détaillée enregistrée pour cet ingrédient.
        </p>

        <div v-if="selectedSourceBreakdown.length" class="shopping-source-table" role="table" aria-label="Ventilation des quantités">
          <div class="shopping-source-table__row shopping-source-table__row--header" role="row">
            <span role="columnheader">Jour</span>
            <span role="columnheader">Repas</span>
            <span role="columnheader">Personnes</span>
            <span role="columnheader">Source</span>
            <span role="columnheader">Base</span>
            <span role="columnheader">Facteur</span>
            <span role="columnheader">Quantité</span>
          </div>
          <div v-for="entry in selectedSourceBreakdown" :key="entry.key" class="shopping-source-table__row" role="row">
            <span role="cell">{{ formatSourceDate(entry.line.slot_date) }}</span>
            <span role="cell">{{ mealSlotLabel(entry.line.slot_code) }}</span>
            <span role="cell">{{ entry.headcount ?? '—' }}</span>
            <span role="cell" class="shopping-source-table__source">{{ entry.sourceLabel }}</span>
            <span role="cell">{{ formatAmount(entry.baseQuantity, entry.line.unit) }}</span>
            <span role="cell">x{{ formatFrenchDecimal(entry.factor, 2) }}</span>
            <strong role="cell">{{ formatAmount(entry.line.scaled_quantity, entry.line.unit) }}</strong>
          </div>
          <div class="shopping-source-table__row shopping-source-table__row--total" role="row">
            <span role="cell">Total lignes</span>
            <strong role="cell">{{ formatAmount(selectedSourceLinesTotal, selectedSourceItem.unit) }}</strong>
          </div>
        </div>
      </section>
    </div>
  </main>
</template>

<style scoped>
.shopping-page {
  width: 100%;
  padding: 24px clamp(14px, 2vw, 28px) 48px;
}

.shopping-page__header,
.shopping-page__list-header,
.shopping-page__summary,
.shopping-page__split {
  display: flex;
  gap: 10px;
  align-items: center;
}

.shopping-page__header {
  justify-content: space-between;
  margin-bottom: 16px;
}

.shopping-page h1,
.shopping-page h2,
.shopping-group h3,
.shopping-rayon h4 {
  margin: 0;
  color: var(--color-text-primary);
  font-weight: 700;
}

.shopping-page h1 {
  font-size: 1.9rem;
}

.shopping-page h2 {
  font-size: 1rem;
}

.shopping-group h3 {
  font-size: 0.92rem;
}

.shopping-rayon h4 {
  font-size: 0.78rem;
  color: var(--color-text-tertiary);
  text-transform: uppercase;
}

.shopping-page__summary {
  min-height: 34px;
  padding: 6px 10px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  background: var(--color-surface);
}

.shopping-page__summary span,
.shopping-page__muted,
.shopping-page__list-header p,
.shopping-picker__item span {
  color: var(--color-text-secondary);
}

.shopping-page label,
.shopping-panel {
  display: grid;
  gap: 6px;
}

.shopping-page label {
  color: var(--color-text-secondary);
  font-size: 0.84rem;
}

.shopping-page input,
.shopping-page select,
.shopping-page button {
  min-height: 36px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  background: var(--color-surface);
  color: var(--color-text-primary);
  font: inherit;
}

.shopping-page input,
.shopping-page select {
  padding: 6px 9px;
}

.shopping-page select[multiple] {
  min-height: 78px;
}

.shopping-page button {
  padding: 6px 12px;
  background: var(--color-primary);
  color: #fff;
  cursor: pointer;
}

.shopping-page button:disabled {
  cursor: not-allowed;
  opacity: 0.52;
}

.shopping-page__error {
  margin: 0 0 12px;
  color: var(--color-danger);
}

.shopping-page__success {
  margin: 0 0 12px;
  color: #23733b;
}

.shopping-page__workbench {
  display: grid;
  grid-template-columns: minmax(240px, 25%) minmax(0, 1fr);
  gap: 14px;
  align-items: start;
  min-width: 0;
}

.shopping-page__side,
.shopping-page__list {
  display: grid;
  gap: 10px;
  min-width: 0;
}

.shopping-panel,
.shopping-page__list,
.shopping-page__empty--panel {
  min-width: 0;
  padding: 12px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  background: var(--color-surface);
}

.shopping-page__list {
  overflow-x: hidden;
}

.shopping-panel__header {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  align-items: baseline;
}

.shopping-panel__header--actions {
  align-items: center;
}

.shopping-panel__header--actions > div {
  display: grid;
  gap: 2px;
  min-width: 0;
}

.shopping-panel__header span {
  color: var(--color-text-tertiary);
  font-size: 0.78rem;
}

.shopping-picker {
  gap: 8px;
}

.shopping-page .shopping-picker__item {
  display: grid;
  gap: 2px;
  width: 100%;
  padding: 8px 10px;
  border-color: var(--color-border);
  background: var(--color-surface);
  color: var(--color-text-primary);
  text-align: left;
}

.shopping-page .shopping-picker__item--active {
  border-color: var(--color-primary);
  background: rgba(37, 75, 230, 0.08);
}

.shopping-picker__item strong,
.shopping-picker__item span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.shopping-picker__more {
  background: var(--color-surface) !important;
  color: var(--color-text-primary) !important;
}

.shopping-picker__new {
  white-space: nowrap;
}

.shopping-picker__sentinel {
  display: grid;
}

.shopping-add {
  gap: 8px;
}

.shopping-mobile-picker {
  display: none;
  min-width: 0;
}

.shopping-mobile-picker label,
.shopping-mobile-picker select {
  width: 100%;
  min-width: 0;
}

.shopping-mobile-picker__header {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 8px;
  align-items: end;
}

.shopping-mobile-picker__footer {
  display: flex;
  gap: 8px;
  justify-content: space-between;
  align-items: center;
}

.shopping-mobile-picker__footer span {
  color: var(--color-text-tertiary);
  font-size: 0.78rem;
}

.shopping-page__list-header {
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: flex-start;
}

.shopping-page__list-header > div {
  min-width: 0;
}

.shopping-page__list-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  justify-content: flex-end;
  align-items: center;
  min-width: 0;
  max-width: 100%;
}

.shopping-segmented {
  display: inline-grid;
  grid-template-columns: repeat(2, minmax(86px, 1fr));
  overflow: hidden;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
}

.shopping-page .shopping-segmented button {
  min-height: 32px;
  padding: 4px 9px;
  border: 0;
  border-radius: 0;
  background: var(--color-surface);
  color: var(--color-text-primary);
}

.shopping-page .shopping-segmented button + button {
  border-left: 1px solid var(--color-border);
}

.shopping-page .shopping-segmented .shopping-segmented__button--active {
  background: var(--color-primary);
  color: #fff;
}

.shopping-segmented--compact {
  grid-template-columns: repeat(2, minmax(82px, 1fr));
}

.shopping-page .shopping-page__secondary {
  border-color: var(--color-border);
  background: var(--color-surface);
  color: var(--color-text-primary);
}

.shopping-supplier-edit {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  min-width: 0;
  max-width: 100%;
}

.shopping-supplier-edit select {
  flex: 1 1 160px;
  min-width: 160px;
  max-width: 100%;
  min-height: 32px;
}

.shopping-supplier-edit span {
  min-width: 28px;
  color: var(--color-text-secondary);
  font-variant-numeric: tabular-nums;
  text-align: right;
}

.shopping-page__warning {
  padding: 4px 7px;
  border-radius: var(--radius-sm);
  background: rgba(215, 0, 21, 0.08);
  color: var(--color-danger);
  font-size: 0.8rem;
  font-weight: 650;
}

.shopping-page__warnings {
  display: grid;
  gap: 4px;
  padding: 0;
  margin: 0;
  color: var(--color-danger);
  list-style: none;
}

.shopping-group {
  display: grid;
  gap: 6px;
  min-width: 0;
  padding-top: 10px;
  border-top: 1px solid var(--color-border);
}

.shopping-rayon {
  display: grid;
  gap: 2px;
  min-width: 0;
}

.shopping-line {
  display: grid;
  grid-template-columns: 28px minmax(72px, 112px) minmax(0, 1fr);
  gap: 8px;
  align-items: center;
  min-width: 0;
  max-width: 100%;
  min-height: 30px;
  padding: 2px 0;
  border-bottom: 1px solid rgba(0, 0, 0, 0.06);
}

.shopping-line:last-child {
  border-bottom: 0;
}

.shopping-line > input[type='checkbox'] {
  min-height: 18px;
  width: 18px;
  justify-self: center;
}

.shopping-line--checked {
  color: var(--color-text-tertiary);
}

.shopping-line--source-view {
  grid-template-columns: 28px minmax(72px, 112px) minmax(0, 1fr) 28px;
  cursor: pointer;
}

.shopping-line--source-view:hover {
  background: rgba(37, 75, 230, 0.04);
}

.shopping-line--source-view:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: 2px;
}

.shopping-line__name {
  overflow: hidden;
  text-align: left;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.shopping-line__quantity {
  text-align: right;
  color: var(--color-text-primary);
  font-variant-numeric: tabular-nums;
}

.shopping-line__quantity-input {
  width: 100%;
  min-width: 112px;
  min-height: 32px;
  padding: 4px 8px;
  text-align: right;
  font-variant-numeric: tabular-nums;
}

.shopping-line__unit {
  overflow: hidden;
  color: var(--color-text-secondary);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.shopping-line__details-wrap {
  display: inline-grid;
  place-items: center;
}

.shopping-page .shopping-line__details {
  display: inline-grid;
  width: 24px;
  min-height: 24px;
  padding: 0;
  place-items: center;
  border-radius: 999px;
  background: var(--color-surface);
  color: var(--color-text-primary);
  font-size: 0.8rem;
  font-weight: 700;
}

.shopping-page .shopping-line__details:disabled {
  opacity: 0.28;
}

.shopping-line--quantity-editing {
  grid-template-columns: minmax(112px, 156px) minmax(42px, 72px) minmax(0, 1fr);
  min-height: 36px;
}

.shopping-line--supplier-editing {
  grid-template-columns: 28px minmax(78px, 112px) minmax(0, 1fr);
  min-height: 32px;
}

.shopping-line--selected {
  background: rgba(37, 75, 230, 0.06);
}

.shopping-page__empty {
  margin: 0;
  color: var(--color-text-secondary);
}

.shopping-modal {
  position: fixed;
  z-index: 200;
  inset: 0;
  display: grid;
  place-items: center;
  padding: 18px;
  background: rgba(0, 0, 0, 0.32);
}

.shopping-modal__panel {
  display: grid;
  gap: 14px;
  width: min(920px, 100%);
  max-height: min(780px, 92vh);
  overflow: auto;
  padding: 16px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  background: var(--color-surface);
  box-shadow: 0 18px 54px rgba(0, 0, 0, 0.18);
}

.shopping-modal__panel--narrow {
  width: min(520px, 100%);
}

.shopping-modal__header {
  display: flex;
  gap: 12px;
  justify-content: space-between;
  align-items: start;
}

.shopping-modal__header p {
  margin: 4px 0 0;
  color: var(--color-text-secondary);
}

.shopping-modal__eyebrow {
  margin: 0 0 3px !important;
  color: var(--color-text-tertiary) !important;
  font-size: 0.78rem;
  text-transform: uppercase;
}

.shopping-page .shopping-modal__close {
  width: 32px;
  min-height: 32px;
  padding: 0;
  border-radius: 999px;
  background: var(--color-surface);
  color: var(--color-text-primary);
}

.shopping-modal__form {
  display: grid;
  gap: 12px;
}

.shopping-modal__form .shopping-page__split {
  flex-wrap: wrap;
}

.shopping-modal__form .shopping-page__split label {
  flex: 1 1 180px;
}

.shopping-modal__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  justify-content: flex-end;
}

.shopping-source-table {
  display: grid;
  gap: 1px;
  overflow: hidden;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  background: var(--color-border);
}

.shopping-source-table__row {
  display: grid;
  grid-template-columns: 96px 120px 52px minmax(160px, 1fr) 112px 78px 116px;
  gap: 8px;
  align-items: center;
  padding: 7px 9px;
  background: var(--color-surface);
  color: var(--color-text-secondary);
  font-size: 0.84rem;
}

.shopping-source-table__row--header {
  color: var(--color-text-tertiary);
  font-size: 0.72rem;
  font-weight: 700;
  text-transform: uppercase;
}

.shopping-source-table__row--total {
  grid-template-columns: 1fr 116px;
  color: var(--color-text-primary);
}

.shopping-source-table__row span:nth-child(3),
.shopping-source-table__row span:nth-child(5),
.shopping-source-table__row span:nth-child(6),
.shopping-source-table__row strong {
  text-align: right;
  font-variant-numeric: tabular-nums;
}

.shopping-source-table__source {
  overflow: hidden;
  color: var(--color-text-primary);
  text-overflow: ellipsis;
  white-space: nowrap;
}

@media (max-width: 960px) {
  .shopping-page__header,
  .shopping-page__workbench {
    grid-template-columns: 1fr;
  }

  .shopping-mobile-picker {
    display: grid;
  }

  .shopping-mobile-picker p {
    margin: 0;
  }

  .shopping-page__side {
    display: none;
  }

  .shopping-page__header,
  .shopping-page__list-header {
    align-items: stretch;
    flex-direction: column;
  }

  .shopping-line {
    grid-template-columns: 24px minmax(64px, 96px) minmax(0, 1fr);
  }

  .shopping-line--source-view {
    grid-template-columns: 24px minmax(64px, 96px) minmax(0, 1fr) 26px;
  }

  .shopping-line--quantity-editing {
    grid-template-columns: minmax(104px, 140px) minmax(38px, 60px) minmax(0, 1fr);
  }

  .shopping-line--supplier-editing {
    grid-template-columns: 24px minmax(70px, 96px) minmax(0, 1fr);
  }

  .shopping-page__list-actions {
    justify-content: flex-start;
  }

  .shopping-supplier-edit {
    flex-wrap: wrap;
  }

  .shopping-modal {
    align-items: stretch;
    padding: 10px;
  }

  .shopping-source-table {
    overflow-x: auto;
  }

  .shopping-source-table__row {
    min-width: 760px;
  }
}

/* Fiche courses — couleurs partagées avec le reste de l'application. */
.shopping-page {
  --shopping-accent: var(--color-primary);
  --shopping-accent-dark: var(--color-primary-dark);
  --shopping-accent-soft: var(--color-accent-soft);
  width: 100%;
  max-width: none;
  min-height: calc(100vh - 61px);
  margin: 0;
  padding: clamp(26px, 4vw, 54px) clamp(18px, 4vw, 56px) 72px;
  background:
    radial-gradient(circle at 82% 2%, rgba(255, 255, 255, 0.92), transparent 29%),
    var(--color-background);
}

.shopping-page__header,
.shopping-page__workbench,
.shopping-page > .shopping-page__error,
.shopping-page > .shopping-page__success {
  width: min(1240px, 100%);
  margin-inline: auto;
}

.shopping-page__header {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 28px;
  align-items: end;
  margin-bottom: 28px;
}

.shopping-page__intro { min-width: 0; }

.shopping-page__title-row {
  display: flex;
  align-items: center;
  gap: 14px;
}

.shopping-page__section-kicker {
  margin: 0 0 7px;
  color: var(--shopping-accent);
  font-size: 0.72rem;
  font-weight: 800;
  letter-spacing: 0.14em;
  text-transform: uppercase;
}

.shopping-page h1 {
  margin: 0;
  color: var(--color-text-primary);
  font-size: clamp(2.6rem, 5vw, 4.6rem);
  font-weight: 760;
  letter-spacing: -0.055em;
  line-height: 0.94;
}

.shopping-page__title-row :deep(.screen-wake-lock) {
  min-height: 40px;
  border-radius: var(--radius-full);
  background: color-mix(in srgb, #fff 88%, transparent);
  color: var(--shopping-accent-dark);
}

.shopping-page__summary {
  min-width: 210px;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px 16px;
  border: 1px solid color-mix(in srgb, var(--shopping-accent) 22%, var(--color-border));
  border-radius: 20px;
  background: color-mix(in srgb, var(--shopping-accent-soft) 56%, #fff);
  box-shadow: 0 14px 34px color-mix(in srgb, var(--shopping-accent) 9%, transparent);
}

.shopping-page__summary-icon {
  width: 42px;
  height: 42px;
  display: grid;
  place-items: center;
  flex: 0 0 auto;
  border-radius: 50%;
  background: var(--shopping-accent);
  color: #fff;
  font-size: 1.2rem;
  font-weight: 800;
}

.shopping-page__summary > div { display: grid; gap: 1px; }

.shopping-page__summary strong {
  color: var(--color-text-primary);
  font-size: 1.45rem;
  font-variant-numeric: tabular-nums;
  line-height: 1;
}

.shopping-page__summary strong small {
  color: var(--color-text-tertiary);
  font-size: 0.82rem;
}

.shopping-page__summary span:not(.shopping-page__summary-icon) {
  color: var(--color-text-secondary);
  font-size: 0.76rem;
}

.shopping-page__error,
.shopping-page__success {
  padding: 11px 14px;
  border: 1px solid color-mix(in srgb, currentColor 24%, transparent);
  border-radius: 12px;
  background: color-mix(in srgb, currentColor 6%, #fff);
}

.shopping-page__workbench {
  grid-template-columns: minmax(248px, 0.29fr) minmax(0, 1fr);
  gap: 20px;
}

.shopping-panel,
.shopping-page__list,
.shopping-page__empty--panel {
  padding: 18px;
  border-color: color-mix(in srgb, var(--shopping-accent) 18%, var(--color-border));
  border-radius: 20px;
  background: color-mix(in srgb, var(--shopping-accent-soft) 7%, var(--color-surface));
  box-shadow: 0 18px 45px rgba(23, 27, 50, 0.06);
}

.shopping-page__list {
  gap: 0;
  padding: 0 22px 22px;
  overflow: clip;
}

.shopping-panel__header { align-items: center; }

.shopping-panel__header h2,
.shopping-page__list-header h2 {
  margin: 0;
  color: var(--color-text-primary);
  font-size: 1.12rem;
  letter-spacing: -0.02em;
}

.shopping-page__list-header {
  gap: 18px;
  margin: 0 -22px;
  padding: 20px 22px 18px;
  border-bottom: 1px solid color-mix(in srgb, var(--shopping-accent) 15%, var(--color-border));
  background: color-mix(in srgb, var(--shopping-accent-soft) 28%, #fff);
}

.shopping-page__list-header p:not(.shopping-page__section-kicker) {
  margin: 5px 0 0;
  color: var(--color-text-secondary);
  font-family: Georgia, 'Times New Roman', serif;
  font-size: 0.92rem;
  font-style: italic;
}

.shopping-page button,
.shopping-page input,
.shopping-page select {
  min-height: 42px;
  border-radius: 11px;
}

.shopping-page button {
  border-color: var(--shopping-accent);
  background: var(--shopping-accent);
  font-size: 0.84rem;
  font-weight: 700;
  transition: transform var(--transition-fast), background var(--transition-fast), border-color var(--transition-fast);
}

.shopping-page button:hover:not(:disabled) {
  border-color: var(--shopping-accent-dark);
  background: var(--shopping-accent-dark);
  transform: translateY(-1px);
}

.shopping-page .shopping-page__secondary,
.shopping-page .shopping-picker__more {
  border-color: color-mix(in srgb, var(--shopping-accent) 24%, var(--color-border));
  background: #fff;
  color: var(--shopping-accent-dark);
}

.shopping-page .shopping-page__secondary:hover:not(:disabled),
.shopping-page .shopping-picker__more:hover:not(:disabled) {
  border-color: color-mix(in srgb, var(--shopping-accent) 48%, var(--color-border));
  background: var(--shopping-accent-soft) !important;
  color: var(--shopping-accent-dark) !important;
}

.shopping-page .shopping-picker__item {
  gap: 5px;
  min-height: 64px;
  padding: 11px 12px;
  border-color: transparent;
  border-radius: 14px;
  background: transparent;
}

.shopping-page .shopping-picker__item:hover:not(:disabled) {
  border-color: color-mix(in srgb, var(--shopping-accent) 22%, var(--color-border));
  background: color-mix(in srgb, var(--shopping-accent-soft) 48%, #fff);
  transform: none;
}

.shopping-page .shopping-picker__item--active {
  border-color: color-mix(in srgb, var(--shopping-accent) 44%, var(--color-border));
  background: var(--shopping-accent-soft);
  box-shadow: inset 3px 0 0 var(--shopping-accent);
}

.shopping-picker__item span {
  color: var(--color-text-secondary);
  font-size: 0.74rem;
}

.shopping-segmented {
  border-color: color-mix(in srgb, var(--shopping-accent) 22%, var(--color-border));
  border-radius: 11px;
  background: #fff;
}

.shopping-page .shopping-segmented button {
  min-height: 38px;
  padding-inline: 12px;
  color: var(--shopping-accent-dark);
}

.shopping-page .shopping-segmented button:hover:not(:disabled) {
  background: var(--shopping-accent-soft);
  transform: none;
}

.shopping-page .shopping-segmented .shopping-segmented__button--active {
  background: var(--shopping-accent);
  color: #fff;
}

.shopping-page__warning {
  padding: 7px 10px;
  border-radius: var(--radius-full);
  background: #fff2e8;
  color: #9a4f1d;
}

.shopping-page__warnings {
  gap: 8px;
  margin: 16px 0 2px;
}

.shopping-page__warnings li {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 12px;
  border: 1px solid #f2cfb7;
  border-radius: 12px;
  background: #fff8f2;
  color: #87451c;
  font-size: 0.84rem;
}

.shopping-page__warnings li > span {
  width: 20px;
  height: 20px;
  display: grid;
  place-items: center;
  flex: 0 0 auto;
  border-radius: 50%;
  background: #b85c24;
  color: #fff;
  font-size: 0.72rem;
  font-weight: 850;
}

.shopping-group {
  gap: 10px;
  padding-top: 22px;
  border-top: 0;
}

.shopping-group > h3 {
  margin: 0;
  color: var(--shopping-accent-dark);
  font-family: Georgia, 'Times New Roman', serif;
  font-size: 1.12rem;
  font-style: italic;
  font-weight: 600;
}

.shopping-page .shopping-group__toggle {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  width: 100%;
  min-height: 36px;
  padding: 2px 0;
  border: 0;
  border-radius: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  font-style: inherit;
  text-align: left;
  transform: none;
}

.shopping-page .shopping-group__toggle:hover:not(:disabled) {
  border-color: transparent;
  background: transparent;
  color: color-mix(in srgb, var(--shopping-accent-dark) 78%, #000);
  transform: none;
}

.shopping-group__toggle-icon {
  flex: 0 0 auto;
  font-family: system-ui, sans-serif;
  font-size: 1.2rem;
  font-style: normal;
  line-height: 1;
  transition: transform var(--transition-fast);
}

.shopping-group__toggle-icon--collapsed {
  transform: rotate(-90deg);
}

.shopping-group__content {
  display: grid;
  gap: 10px;
  min-width: 0;
}

.shopping-rayon {
  gap: 0;
  overflow: hidden;
  border: 1px solid color-mix(in srgb, var(--shopping-accent) 13%, var(--color-border));
  border-radius: 15px;
  background: #fff;
}

.shopping-rayon > h4 {
  margin: 0;
  padding: 9px 14px;
  border-bottom: 1px solid color-mix(in srgb, var(--shopping-accent) 12%, var(--color-border));
  background: color-mix(in srgb, var(--shopping-accent-soft) 38%, #fff);
  color: var(--color-text-tertiary);
  font-size: 0.68rem;
  font-weight: 850;
  letter-spacing: 0.1em;
  text-transform: uppercase;
}

.shopping-line {
  min-height: 54px;
  padding: 7px 12px;
  border-bottom-color: color-mix(in srgb, var(--shopping-accent) 10%, var(--color-border));
}

.shopping-line--source-view:hover {
  background: color-mix(in srgb, var(--shopping-accent-soft) 34%, #fff);
}

.shopping-line--source-view:focus-visible {
  outline-color: var(--shopping-accent);
  outline-offset: -2px;
}

.shopping-line > input[type='checkbox'] {
  width: 21px;
  min-height: 21px;
  accent-color: var(--shopping-accent);
}

.shopping-line__quantity {
  color: var(--shopping-accent-dark);
  font-size: 0.85rem;
  font-weight: 750;
}

.shopping-line__name {
  font-size: 0.94rem;
  font-weight: 570;
}

.shopping-line--checked .shopping-line__name {
  text-decoration: line-through;
  text-decoration-thickness: 1px;
}

.shopping-page .shopping-line__details {
  width: 28px;
  min-height: 28px;
  border-color: color-mix(in srgb, var(--shopping-accent) 22%, var(--color-border));
  color: var(--shopping-accent-dark);
}

.shopping-modal {
  background: rgba(23, 27, 50, 0.38);
  backdrop-filter: blur(5px);
}

.shopping-modal__panel {
  padding: 22px;
  border-color: color-mix(in srgb, var(--shopping-accent) 20%, var(--color-border));
  border-radius: 22px;
  box-shadow: 0 28px 75px rgba(23, 27, 50, 0.22);
}

.shopping-modal__eyebrow { color: var(--shopping-accent) !important; }
.shopping-source-table { border-radius: 14px; }

@media (max-width: 960px) {
  .shopping-page {
    min-height: calc(100vh - 61px);
    padding: 22px 14px 48px;
  }

  .shopping-page__header {
    grid-template-columns: 1fr;
    gap: 18px;
    margin-bottom: 18px;
  }

  .shopping-page__title-row {
    align-items: flex-start;
    justify-content: space-between;
  }

  .shopping-page h1 { font-size: clamp(2.4rem, 13vw, 3.65rem); }

  .shopping-page__title-row :deep(.screen-wake-lock) {
    min-width: 40px;
    padding: 0;
  }

  .shopping-page__title-row :deep(.screen-wake-lock span) { display: none; }
  .shopping-page__summary {
    min-width: 0;
    width: 100%;
  }

  .shopping-page__workbench {
    grid-template-columns: minmax(0, 1fr);
    gap: 12px;
  }

  .shopping-mobile-picker {
    padding: 14px;
    border-radius: 17px;
  }

  .shopping-mobile-picker__header { grid-template-columns: 1fr; }
  .shopping-mobile-picker__header .shopping-picker__new { width: 100%; }

  .shopping-page__list {
    padding: 0 12px 16px;
    border-radius: 18px;
  }

  .shopping-page__list-header {
    position: static;
    gap: 14px;
    margin: 0 -12px;
    padding: 15px 12px;
    background: color-mix(in srgb, var(--shopping-accent-soft) 46%, #fff);
  }

  .shopping-page__list-actions {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    width: 100%;
    gap: 7px;
  }

  .shopping-page__list-actions > .shopping-segmented {
    grid-column: 1 / -1;
    width: 100%;
  }

  .shopping-page__list-actions > button {
    width: 100%;
    min-width: 0;
    padding-inline: 8px;
  }

  .shopping-page__list-actions > .shopping-page__warning,
  .shopping-page__list-actions > .shopping-supplier-edit { grid-column: 1 / -1; }
  .shopping-group { padding-top: 18px; }

  .shopping-line,
  .shopping-line--source-view {
    grid-template-columns: 26px minmax(66px, 88px) minmax(0, 1fr) 30px;
    gap: 6px;
    min-height: 58px;
    padding: 8px;
  }

  .shopping-line--quantity-editing {
    grid-template-columns: minmax(88px, 112px) minmax(38px, 54px) minmax(0, 1fr);
  }

  .shopping-line--supplier-editing {
    grid-template-columns: 26px minmax(66px, 88px) minmax(0, 1fr);
  }

  .shopping-line__name {
    white-space: normal;
    line-height: 1.25;
  }

  .shopping-modal__panel {
    max-height: calc(100vh - 20px);
    padding: 18px;
    border-radius: 18px;
  }
}

@media (max-width: 430px) {
  .shopping-page { padding-inline: 10px; }
  .shopping-page__list-actions { grid-template-columns: 1fr; }

  .shopping-page__list-actions > .shopping-segmented,
  .shopping-page__list-actions > .shopping-page__warning,
  .shopping-page__list-actions > .shopping-supplier-edit { grid-column: 1; }

  .shopping-line,
  .shopping-line--source-view {
    grid-template-columns: 24px 72px minmax(0, 1fr) 28px;
  }

  .shopping-modal__form .shopping-page__split {
    display: grid;
    grid-template-columns: 1fr;
  }

  .shopping-modal__actions > button { flex: 1 1 0; }
}
</style>
