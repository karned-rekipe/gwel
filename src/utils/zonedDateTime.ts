const zonedParts = (value: Date, timeZone: string): Record<string, string> => Object.fromEntries(
  new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  })
    .formatToParts(value)
    .filter((part) => part.type !== 'literal')
    .map((part) => [part.type, part.value]),
)

const localValueFromParts = (parts: Record<string, string>): string => (
  `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`
)

export const zonedDateTimeLocalFromIso = (value: string, timeZone: string): string => (
  localValueFromParts(zonedParts(new Date(value), timeZone))
)

export const isoFromZonedDateTimeLocal = (value: string, timeZone: string): string | null => {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value)
  if (!match) return null
  const [, year, month, day, hour, minute] = match
  const desiredAsUtc = Date.UTC(Number(year), Number(month) - 1, Number(day), Number(hour), Number(minute))
  let candidate = desiredAsUtc

  for (let attempt = 0; attempt < 4; attempt += 1) {
    const parts = zonedParts(new Date(candidate), timeZone)
    const representedAsUtc = Date.UTC(
      Number(parts.year),
      Number(parts.month) - 1,
      Number(parts.day),
      Number(parts.hour),
      Number(parts.minute),
    )
    const correction = desiredAsUtc - representedAsUtc
    candidate += correction
    if (correction === 0) break
  }

  const instant = new Date(candidate)
  if (Number.isNaN(instant.getTime()) || localValueFromParts(zonedParts(instant, timeZone)) !== value) {
    return null
  }
  return instant.toISOString()
}
