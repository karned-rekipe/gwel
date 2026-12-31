import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { mealPlannerService, type MealCalendarParams } from '@/services/mealPlannerService'
import { ApiClientError, isNotFoundError } from '@/services/http'
import type { MealItem, MealItemPayload, MealItemRef, MealPlanCreate, MealPlanRead, MealPlanStatus, MealPlanSummary, MealSlot, SlotPatchOperation } from '@/types/mealPlan'
import { createAsyncQueue } from '@/utils/asyncQueue'
import { createClientUuid } from '@/utils/clientUuid'
import { refreshMealRecipes } from '@/utils/refreshedMealRecipes'

const messageFrom = (err: unknown): string => (err instanceof Error ? err.message : 'Action impossible.')
const clonePlan = (plan: MealPlanRead): MealPlanRead => JSON.parse(JSON.stringify(plan)) as MealPlanRead
const pendingItemUuid = (): string => `pending-${createClientUuid()}`
const isoToday = (): string => new Date().toISOString().slice(0, 10)

const emptyCalendarPlan = (params: MealCalendarParams): MealPlanRead => {
  const now = new Date().toISOString()
  const dateStart = params.date_from || isoToday()
  const dateEnd = params.date_to || dateStart

  return {
    uuid: 'local-calendar-placeholder',
    version: 0,
    created_at: now,
    updated_at: now,
    name: 'Planning',
    status: 'draft',
    date_start: dateStart,
    date_end: dateEnd,
    slots: [],
    migration_metadata: null,
  }
}

export const useMealPlanStore = defineStore('mealPlan', () => {
  const list = ref<MealPlanSummary[]>([])
  const listTotal = ref(0)
  const current = ref<MealPlanRead | null>(null)
  const currentEtag = ref<string | null>(null)
  const loading = ref(false)
  const error = ref<string | null>(null)
  const planningRevision = ref(0)
  const enqueueCurrentRequest = createAsyncQueue()
  let viewFetchSerial = 0
  let currentOperationSerial = 0
  let currentStateSerial = 0
  let freshnessRevision = 0
  let refreshedRevision = 0

  const isReadonly = computed(() => current.value?.status === 'done' || current.value?.status === 'abandoned')

  function replaceCurrent(
    serial: number,
    plan: MealPlanRead | null,
    etag: string | null,
  ): boolean {
    if (serial < currentStateSerial) return false
    currentStateSerial = serial
    current.value = plan
    currentEtag.value = etag
    return true
  }

  async function fetchList(params: Parameters<typeof mealPlannerService.list>[0] = {}): Promise<void> {
    loading.value = true
    error.value = null
    try {
      const response = await mealPlannerService.list(params)
      list.value = response.data
      listTotal.value = response.pagination.total
    } catch (err) {
      error.value = messageFrom(err)
    } finally {
      loading.value = false
    }
  }

  async function fetchOne(uuid: string): Promise<void> {
    const serial = ++viewFetchSerial
    const stateSerial = ++currentOperationSerial
    const requestedFreshnessRevision = freshnessRevision
    const fresh = requestedFreshnessRevision > refreshedRevision
    loading.value = true
    error.value = null
    try {
      const { payload, etag } = await enqueueCurrentRequest(() => mealPlannerService.get(uuid, { fresh }))
      refreshedRevision = Math.max(refreshedRevision, requestedFreshnessRevision)
      if (serial === viewFetchSerial) {
        replaceCurrent(stateSerial, payload.data ?? null, etag)
      }
    } catch (err) {
      if (serial === viewFetchSerial && stateSerial >= currentStateSerial) error.value = messageFrom(err)
    } finally {
      if (serial === viewFetchSerial) loading.value = false
    }
  }

  async function fetchCalendar(params: MealCalendarParams = {}): Promise<void> {
    const serial = ++viewFetchSerial
    const stateSerial = ++currentOperationSerial
    const requestedFreshnessRevision = freshnessRevision
    const fresh = requestedFreshnessRevision > refreshedRevision
    loading.value = true
    error.value = null
    try {
      const { payload, etag } = await enqueueCurrentRequest(() => (
        mealPlannerService.calendar(params, { fresh })
      ))
      refreshedRevision = Math.max(refreshedRevision, requestedFreshnessRevision)
      if (serial === viewFetchSerial) {
        replaceCurrent(stateSerial, payload.data ?? null, etag)
      }
    } catch (err) {
      if (isNotFoundError(err)) {
        if (serial === viewFetchSerial) {
          replaceCurrent(stateSerial, emptyCalendarPlan(params), null)
        }
        return
      }
      if (serial === viewFetchSerial && stateSerial >= currentStateSerial) error.value = messageFrom(err)
    } finally {
      if (serial === viewFetchSerial) loading.value = false
    }
  }

  function notifyPlanningChanged(): void {
    freshnessRevision += 1
    planningRevision.value += 1
  }

  function reflectExternalCalendarPatch(planUuid: string, operations: SlotPatchOperation[]): boolean {
    if (!current.value || current.value.uuid !== planUuid) return false
    applyOptimisticCalendarPatch(operations)
    return true
  }

  async function create(input: MealPlanCreate): Promise<MealPlanRead> {
    const stateSerial = ++currentOperationSerial
    const idempotencyKey = createClientUuid()
    const { payload, etag } = await enqueueCurrentRequest(() => mealPlannerService.create(input, idempotencyKey))
    if (!payload.data) throw new Error('Création impossible.')
    replaceCurrent(stateSerial, payload.data, etag)
    return payload.data
  }

  async function applyPatch(operations: SlotPatchOperation[]): Promise<void> {
    if (!current.value || !currentEtag.value) throw new Error('Aucun plan chargé.')
    const stateSerial = ++currentOperationSerial
    const targetPlanUuid = current.value.uuid
    const { payload, etag } = await enqueueCurrentRequest(() => {
      if (current.value?.uuid !== targetPlanUuid || !currentEtag.value) {
        throw new Error('Le plan affiché a changé. Recharge-le avant de modifier ce repas.')
      }
      return mealPlannerService.patch(targetPlanUuid, currentEtag.value, operations)
    })
    replaceCurrent(stateSerial, payload.data ?? current.value, etag)
  }

  function findOrCreateSlot(plan: MealPlanRead, operation: SlotPatchOperation): MealSlot {
    let slot = plan.slots.find((item) => item.date === operation.slot_date && item.slot_code === operation.slot_code)
    if (!slot) {
      slot = {
        date: operation.slot_date,
        slot_code: operation.slot_code,
        headcount: null,
        headcount_source: null,
        member_ids: [],
        items: [],
        routine_occurrences: [],
      }
      plan.slots.push(slot)
    }
    return slot
  }

  function itemFromPayload(payload: MealItemPayload, position: number): MealItem {
    return {
      uuid: payload.uuid ?? pendingItemUuid(),
      position: payload.position ?? position,
      item_type: payload.item_type,
      headcount: payload.headcount ?? null,
      member_ids: payload.member_ids ?? [],
      recipe_uuid: payload.recipe_uuid ?? null,
      recipe_snapshot: payload.recipe_snapshot ?? null,
      recipe_status: null,
      recipe_modified: false,
      preparation_progress: payload.preparation_progress ?? null,
      service_time: payload.service_time ?? null,
      service_at: null,
      ingredient_uuid: payload.ingredient_uuid ?? null,
      ingredient_name: payload.ingredient_name ?? null,
      ingredient_quantity: payload.ingredient_quantity ?? null,
      ingredient_unit: payload.ingredient_unit ?? null,
      note: payload.note ?? null,
      legacy_id: payload.legacy_id ?? null,
    }
  }

  function renumber(items: MealItem[]): MealItem[] {
    return items.map((item, position) => ({ ...item, position }))
  }

  function applyOptimisticCalendarPatch(operations: SlotPatchOperation[]): MealPlanRead | null {
    if (!current.value) return null
    const optimistic = clonePlan(current.value)
    for (const operation of operations) {
      const slot = findOrCreateSlot(optimistic, operation)
      if (operation.op === 'set_headcount') {
        slot.headcount = operation.headcount ?? null
        slot.headcount_source = 'manual'
      } else if (operation.op === 'set_members') {
        const memberIds = operation.member_ids ?? []
        slot.member_ids = memberIds
        slot.headcount = memberIds.length
        slot.headcount_source = 'manual'
      } else if (operation.op === 'add_item' && operation.item) {
        slot.items = renumber([...slot.items, itemFromPayload(operation.item, slot.items.length)])
      } else if (operation.op === 'remove_item' && operation.item_uuid) {
        slot.items = renumber(slot.items.filter((item) => item.uuid !== operation.item_uuid))
      } else if (operation.op === 'update_item' && operation.item_uuid && operation.item) {
        const replacement = operation.item
        slot.items = renumber(slot.items.map((item) => (
          item.uuid === operation.item_uuid ? itemFromPayload({ ...replacement, uuid: operation.item_uuid }, item.position) : item
        )))
      } else if (operation.op === 'reorder_items' && operation.new_positions) {
        slot.items = renumber([...slot.items].sort((left, right) => (
          (operation.new_positions?.[left.uuid] ?? left.position) - (operation.new_positions?.[right.uuid] ?? right.position)
        )))
      } else if (operation.op === 'set_preparation_progress' && operation.item_uuid && operation.preparation_progress) {
        slot.items = slot.items.map((item) => (
          item.uuid === operation.item_uuid
            ? { ...item, preparation_progress: operation.preparation_progress }
            : item
        ))
      }
    }
    current.value = optimistic
    return optimistic
  }

  async function applyCalendarPatch(operations: SlotPatchOperation[], params: MealCalendarParams = {}): Promise<void> {
    const stateSerial = ++currentOperationSerial
    await enqueueCurrentRequest(async () => {
      const previous = current.value ? clonePlan(current.value) : null
      const previousEtag = currentEtag.value
      currentStateSerial = stateSerial
      applyOptimisticCalendarPatch(operations)

      try {
        const { payload, etag } = await mealPlannerService.patchCalendar(operations, params)
        if (stateSerial === currentStateSerial) {
          replaceCurrent(stateSerial, payload.data ?? current.value, etag)
        }
      } catch (err) {
        if (stateSerial === currentStateSerial && previous) {
          replaceCurrent(stateSerial, previous, previousEtag)
        }
        throw err
      }
    })
  }

  async function transition(target: MealPlanStatus): Promise<void> {
    if (!current.value || !currentEtag.value) throw new Error('Aucun plan chargé.')
    const stateSerial = ++currentOperationSerial
    const targetPlanUuid = current.value.uuid
    const { payload, etag } = await enqueueCurrentRequest(() => {
      if (current.value?.uuid !== targetPlanUuid || !currentEtag.value) {
        throw new Error('Le plan affiché a changé. Recharge-le avant de modifier son statut.')
      }
      return mealPlannerService.transition(targetPlanUuid, currentEtag.value, target)
    })
    replaceCurrent(stateSerial, payload.data ?? current.value, etag)
  }

  async function refreshSnapshots(items: MealItemRef[], calendarParams?: MealCalendarParams): Promise<void> {
    if (!current.value || !currentEtag.value) throw new Error('Aucun plan chargé.')
    const stateSerial = ++currentOperationSerial
    const targetPlanUuid = current.value.uuid
    const { payload, etag } = await enqueueCurrentRequest(async () => {
      if (current.value?.uuid !== targetPlanUuid || !currentEtag.value) {
        throw new Error('Le plan affiché a changé. Recharge-le avant de rafraîchir les recettes.')
      }
      const currentVersion = currentEtag.value
      return refreshMealRecipes(
        items,
        async () => {
          try {
            return await mealPlannerService.refreshSnapshots(targetPlanUuid, currentVersion, items)
          } catch (error) {
            if (error instanceof ApiClientError && (error.status === 409 || error.status === 412)) {
              throw new Error('Le planning a changé. Recharge-le avant de réessayer.')
            }
            if (error instanceof ApiClientError && !error.status) {
              throw new Error('Le résultat de l’actualisation est incertain. Recharge le planning avant de réessayer.')
            }
            throw error
          }
        },
        (etag) => { replaceCurrent(stateSerial, current.value, etag) },
        calendarParams ? () => mealPlannerService.calendar(calendarParams, { fresh: true }) : undefined,
      )
    })
    replaceCurrent(stateSerial, payload.data ?? current.value, etag)
  }

  async function removeCurrent(): Promise<void> {
    if (!current.value || !currentEtag.value) throw new Error('Aucun plan chargé.')
    const stateSerial = ++currentOperationSerial
    const targetPlanUuid = current.value.uuid
    await enqueueCurrentRequest(() => {
      if (current.value?.uuid !== targetPlanUuid || !currentEtag.value) {
        throw new Error('Le plan affiché a changé. Recharge-le avant de le supprimer.')
      }
      return mealPlannerService.remove(targetPlanUuid, currentEtag.value)
    })
    replaceCurrent(stateSerial, null, null)
  }

  return {
    list,
    listTotal,
    current,
    currentEtag,
    loading,
    error,
    planningRevision,
    isReadonly,
    fetchList,
    fetchOne,
    fetchCalendar,
    notifyPlanningChanged,
    reflectExternalCalendarPatch,
    create,
    applyPatch,
    applyCalendarPatch,
    transition,
    refreshSnapshots,
    removeCurrent,
  }
})
