const MANILA_OFFSET_MS = 8 * 60 * 60 * 1000
const YEAR_MONTH_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/

export function getManilaTodayDate(): string {
  return new Date(Date.now() + MANILA_OFFSET_MS).toISOString().slice(0, 10)
}

export function getManilaCurrentMonth(): string {
  return new Date(Date.now() + MANILA_OFFSET_MS).toISOString().slice(0, 7)
}

export function useDefaultDates() {
  const config = useRuntimeConfig()

  const rawMonth = String(config.public.defaultMonth ?? '').trim()
  const rawDate = String(config.public.defaultDate ?? '').trim()
  const rawCalendarDate = String(config.public.defaultCalendarDate ?? '').trim()

  const defaultMonth =
    rawMonth.toLowerCase() === 'today' || !YEAR_MONTH_REGEX.test(rawMonth)
      ? getManilaCurrentMonth()
      : rawMonth

  const defaultDate =
    rawDate.toLowerCase() === 'today' || !ISO_DATE_REGEX.test(rawDate)
      ? getManilaTodayDate()
      : rawDate

  const defaultCalendarDate =
    rawCalendarDate.toLowerCase() === 'today' || !ISO_DATE_REGEX.test(rawCalendarDate)
      ? defaultDate
      : rawCalendarDate

  function getDefaultMonthStartDate(): Date {
    const [yearStr, monthStr] = defaultMonth.split('-')
    const year = Number(yearStr)
    const month = Number(monthStr)
    if (Number.isNaN(year) || Number.isNaN(month)) {
      const now = new Date()
      return new Date(now.getFullYear(), now.getMonth(), 1)
    }
    return new Date(year, month - 1, 1)
  }

  return {
    defaultMonth,
    defaultDate,
    defaultCalendarDate,
    getDefaultMonthStartDate,
  }
}
