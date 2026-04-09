import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

/**
 * Merge Tailwind classes with clsx
 */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/**
 * Format currency with restaurant settings
 */
export function formatCurrency(
  amount: number,
  currency: string = 'GNF',
  locale: string = 'fr-FR'
): string {
  // African currencies (XOF, XAF, GNF) don't have decimal places
  const noDecimalCurrencies = ['XOF', 'XAF', 'GNF', 'CFA']
  const decimals = noDecimalCurrencies.includes(currency) ? 0 : 2

  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    }).format(amount)
  } catch {
    // Fallback for unsupported currency codes
    return `${new Intl.NumberFormat(locale).format(amount)} ${currency}`
  }
}

/**
 * Format date to locale string
 */
export function formatDate(
  date: Date | string | number,
  options: Intl.DateTimeFormatOptions = {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }
): string {
  const d = new Date(date)
  return d.toLocaleDateString('fr-FR', options)
}

/**
 * Format time to locale string
 */
export function formatTime(date: Date | string | number): string {
  const d = new Date(date)
  return d.toLocaleTimeString('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
  })
}

/**
 * Format date and time
 */
export function formatDateTime(date: Date | string | number): string {
  return `${formatDate(date)} ${formatTime(date)}`
}

/**
 * Generate a unique ID
 */
export function generateId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 9)}`
}

/**
 * Debounce function
 */
export function debounce<T extends (...args: Parameters<T>) => void>(
  fn: T,
  delay: number
): (...args: Parameters<T>) => void {
  let timeoutId: ReturnType<typeof setTimeout>
  return (...args: Parameters<T>) => {
    clearTimeout(timeoutId)
    timeoutId = setTimeout(() => fn(...args), delay)
  }
}

/**
 * Truncate text with ellipsis
 */
export function truncate(text: string, maxLength: number): string {
  if (text.length <= maxLength) return text
  return text.slice(0, maxLength - 3) + '...'
}

/**
 * Get initials from name
 */
export function getInitials(name: string): string {
  return name
    .split(' ')
    .map((n) => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2)
}

/**
 * Sleep for a specified duration
 */
export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/**
 * Check if object is empty
 */
export function isEmpty(obj: object): boolean {
  return Object.keys(obj).length === 0
}

/**
 * Get start and end of day timestamps
 */
export function getDayBounds(date: Date = new Date()): { start: number; end: number } {
  const start = new Date(date)
  start.setHours(0, 0, 0, 0)

  const end = new Date(date)
  end.setHours(23, 59, 59, 999)

  return { start: start.getTime(), end: end.getTime() }
}

/**
 * Get start and end of week timestamps
 */
export function getWeekBounds(date: Date = new Date()): { start: number; end: number } {
  const start = new Date(date)
  const day = start.getDay()
  const diff = start.getDate() - day + (day === 0 ? -6 : 1) // Monday as first day
  start.setDate(diff)
  start.setHours(0, 0, 0, 0)

  const end = new Date(start)
  end.setDate(end.getDate() + 6)
  end.setHours(23, 59, 59, 999)

  return { start: start.getTime(), end: end.getTime() }
}

/**
 * Get start and end of month timestamps
 */
export function getMonthBounds(date: Date = new Date()): { start: number; end: number } {
  const start = new Date(date.getFullYear(), date.getMonth(), 1)
  start.setHours(0, 0, 0, 0)

  const end = new Date(date.getFullYear(), date.getMonth() + 1, 0)
  end.setHours(23, 59, 59, 999)

  return { start: start.getTime(), end: end.getTime() }
}

/**
 * Get start and end of year timestamps (last 365 days)
 */
export function getYearBounds(date: Date = new Date()): { start: number; end: number } {
  const end = new Date(date)
  end.setHours(23, 59, 59, 999)

  const start = new Date(date)
  start.setFullYear(start.getFullYear() - 1)
  start.setHours(0, 0, 0, 0)

  return { start: start.getTime(), end: end.getTime() }
}

/**
 * Calculate percentage change
 */
export function percentageChange(current: number, previous: number): number {
  if (previous === 0) return current > 0 ? 100 : 0
  return ((current - previous) / previous) * 100
}
