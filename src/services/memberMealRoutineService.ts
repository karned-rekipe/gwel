import { appConfig } from '@/config/env'
import { createHttpClient, unwrapApiResponse } from '@/services/http'
import type { ApiResponse } from '@/types/api'
import type {
  MemberMealRoutine,
  MemberMealRoutinePayload,
} from '@/types/memberMealRoutine'

const mealPlannerApi = createHttpClient(`${appConfig.services.mealPlannerApiBaseUrl}/v1`)

const readEtag = (headers: Record<string, unknown>): string => String(headers.etag ?? headers.ETag ?? '')
const versionEtag = (version: number): string => `W/"${version}"`

export const memberMealRoutineService = {
  async list(memberId?: string): Promise<MemberMealRoutine[]> {
    const response = await mealPlannerApi.get<ApiResponse<MemberMealRoutine[]>>('/member-meal-routines/', {
      params: memberId ? { member_id: memberId } : {},
    })
    return unwrapApiResponse(response.data)
  },

  async get(uuid: string): Promise<{ payload: MemberMealRoutine; etag: string }> {
    const response = await mealPlannerApi.get<ApiResponse<MemberMealRoutine>>(`/member-meal-routines/${uuid}`)
    return { payload: unwrapApiResponse(response.data), etag: readEtag(response.headers) }
  },

  async create(payload: MemberMealRoutinePayload): Promise<MemberMealRoutine> {
    const response = await mealPlannerApi.post<ApiResponse<MemberMealRoutine>>('/member-meal-routines/', payload)
    return unwrapApiResponse(response.data)
  },

  async update(routine: MemberMealRoutine, payload: MemberMealRoutinePayload): Promise<MemberMealRoutine> {
    const response = await mealPlannerApi.put<ApiResponse<MemberMealRoutine>>(
      `/member-meal-routines/${routine.uuid}`,
      payload,
      { headers: { 'If-Match': versionEtag(routine.version) } },
    )
    return unwrapApiResponse(response.data)
  },

  async remove(routine: MemberMealRoutine): Promise<void> {
    await mealPlannerApi.delete(`/member-meal-routines/${routine.uuid}`, {
      headers: { 'If-Match': versionEtag(routine.version) },
    })
  },

  async skipOccurrence(
    routineUuid: string,
    occurrenceDate: string,
    occurrenceSlotCode: string,
  ): Promise<MemberMealRoutine> {
    const current = await this.get(routineUuid)
    if (current.payload.slot_code !== occurrenceSlotCode) {
      throw new Error('Cette habitude a changé de moment. Actualise le planning avant de l’ignorer.')
    }
    const response = await mealPlannerApi.post<ApiResponse<{
      routine: MemberMealRoutine
    }>>(
      `/member-meal-routines/${routineUuid}/exceptions`,
      { occurrence_date: occurrenceDate },
      { headers: { 'If-Match': current.etag || versionEtag(current.payload.version) } },
    )
    return unwrapApiResponse(response.data).routine
  },

  async restoreOccurrence(routine: MemberMealRoutine, occurrenceDate: string): Promise<MemberMealRoutine> {
    const response = await mealPlannerApi.delete<ApiResponse<MemberMealRoutine>>(
      `/member-meal-routines/${routine.uuid}/exceptions/${occurrenceDate}`,
      { headers: { 'If-Match': versionEtag(routine.version) } },
    )
    return unwrapApiResponse(response.data)
  },
}
