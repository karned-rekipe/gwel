export const formatFrenchDecimal = (
  value: number | null | undefined,
  maximumFractionDigits = 1,
): string => {
  if (value === null || value === undefined) return '—'
  return value.toLocaleString('fr-FR', {
    minimumFractionDigits: 0,
    maximumFractionDigits,
  })
}
