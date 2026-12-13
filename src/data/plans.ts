export const plans = {
  hourly: { label: 'Theo giờ', duration: '1 giờ', price: 19000, group: 'time' },
  daily: { label: 'Theo ngày', duration: '24 giờ', price: 69000, group: 'time' },
  credits: { label: 'Theo lượt', duration: '10 lượt', price: 49000, group: 'credits' },
} as const

export type PlanId = keyof typeof plans

export const defaultPlanId: PlanId = 'hourly'

export const planIds = Object.keys(plans) as PlanId[]

export const membershipTiers = [
  { id: 'basic', label: 'Cơ bản', discount: 0 },
  { id: 'plus', label: 'Plus', discount: 10 },
  { id: 'pro', label: 'Pro', discount: 20 },
] as const

export type MembershipTier = (typeof membershipTiers)[number]

export const formatVnd = new Intl.NumberFormat('vi-VN', {
  style: 'currency',
  currency: 'VND',
  maximumFractionDigits: 0,
}).format
