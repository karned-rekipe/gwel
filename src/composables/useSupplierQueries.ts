import { useQuery } from '@tanstack/vue-query'
import { shoppingService } from '@/services/shoppingService'

export const supplierKeys = {
  all: ['suppliers'] as const,
  list: () => [...supplierKeys.all, 'list'] as const,
}

export function useSuppliers() {
  return useQuery({
    queryKey: supplierKeys.list(),
    queryFn: () => shoppingService.listAllSuppliers(),
    staleTime: 5 * 60 * 1000,
  })
}
