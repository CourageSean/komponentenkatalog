const COUNT = new Intl.NumberFormat('de-DE')
const EURO = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 })
const DATE = new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium', timeZone: 'Europe/Berlin' })
const TIME = new Intl.DateTimeFormat('de-DE', { timeStyle: 'medium', timeZone: 'Europe/Berlin' })

export const formatCount = (value: number) => COUNT.format(value)
export const formatPrice = (cents: number) => EURO.format(cents / 100)
export const formatDate = (date: Date) => DATE.format(date)
export const formatTime = (date: Date) => TIME.format(date)
