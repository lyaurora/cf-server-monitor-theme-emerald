import { getCurrencyDisplaySymbol } from '@/utils/financeHelper'

/** 计费周期类型 */
export type BillingCycleType = 'monthly' | 'quarterly' | 'semi_annual' | 'annual' | 'biennial' | 'triennial' | 'quadrennial' | 'quinquennial' | 'once' | 'custom'

/** 过期状态类型 */
export type ExpireStatus = 'expired' | 'critical' | 'warning' | 'normal' | 'long_term'

/** 计费周期范围配置（天） */
const BILLING_CYCLE_RANGES: Array<{ type: BillingCycleType, min: number, max: number }> = [
  { type: 'monthly', min: 27, max: 32 },
  { type: 'quarterly', min: 87, max: 95 },
  { type: 'semi_annual', min: 175, max: 185 },
  { type: 'annual', min: 360, max: 370 },
  { type: 'biennial', min: 720, max: 750 },
  { type: 'triennial', min: 1080, max: 1150 },
  { type: 'quadrennial', min: 1440, max: 1500 },
  { type: 'quinquennial', min: 1800, max: 1850 },
]

/** 过期状态阈值配置（天） */
const EXPIRE_THRESHOLDS = {
  critical: 7, // 7天内过期显示红色
  warning: 15, // 15天内过期显示橙色
  long_term: 36500, // 约100年视为长期
} as const

const TAG_COLOR_SUFFIX_REGEX = /<(?:ruby|gray|gold|bronze|brown|yellow|amber|orange|tomato|red|crimson|pink|plum|purple|violet|iris|indigo|blue|cyan|teal|jade|green|grass|lime|mint|sky)>$/i
const TAG_SEPARATOR_REGEX = /[,;]/

/**
 * 解析计费周期类型
 * @param billingCycle 计费周期（天）
 * @returns 计费周期类型
 */
export function parseBillingCycleType(billingCycle: number): BillingCycleType {
  if (billingCycle === -1)
    return 'once'

  for (const range of BILLING_CYCLE_RANGES) {
    if (billingCycle >= range.min && billingCycle <= range.max) {
      return range.type
    }
  }

  return 'custom'
}

/**
 * 获取计费周期的显示文本
 * @param billingCycle 计费周期（天）
 * @param lang 语言
 * @returns 显示文本
 */
export function getBillingCycleText(billingCycle: number, lang: 'zh-CN' | 'en-US' = 'zh-CN'): string {
  const type = parseBillingCycleType(billingCycle)

  const texts: Record<BillingCycleType, Record<'zh-CN' | 'en-US', string>> = {
    monthly: { 'zh-CN': '月', 'en-US': 'Month' },
    quarterly: { 'zh-CN': '季', 'en-US': 'Quarter' },
    semi_annual: { 'zh-CN': '半年', 'en-US': 'Semi-Annual' },
    annual: { 'zh-CN': '年', 'en-US': 'Year' },
    biennial: { 'zh-CN': '两年', 'en-US': 'Biennial' },
    triennial: { 'zh-CN': '三年', 'en-US': 'Triennial' },
    quadrennial: { 'zh-CN': '四年', 'en-US': 'Quadrennial' },
    quinquennial: { 'zh-CN': '五年', 'en-US': 'Quinquennial' },
    once: { 'zh-CN': '一次性', 'en-US': 'Once' },
    custom: { 'zh-CN': `${billingCycle} 天`, 'en-US': `${billingCycle} Days` },
  }

  return texts[type][lang]
}

/**
 * 计算距离过期的天数
 * @param expiredAt 过期时间（字符串或时间戳）
 * @returns 距离过期的天数，负数表示已过期
 */
export function getDaysUntilExpired(expiredAt: string | number | undefined, now = Date.now()): number {
  if (!expiredAt)
    return 0

  // CFSM uses native Date: YYYY-MM-DD expires at UTC midnight, with days rounded up.
  const expiresAt = new Date(expiredAt).getTime()

  if (!Number.isFinite(expiresAt))
    return 0

  return Math.ceil((expiresAt - now) / 86_400_000)
}

/**
 * 获取过期状态
 * @param expiredAt 过期时间
 * @returns 过期状态
 */
export function getExpireStatus(expiredAt: string | number | undefined, now = Date.now()): ExpireStatus {
  const days = getDaysUntilExpired(expiredAt, now)
  if (days <= 0)
    return 'expired'

  if (days < EXPIRE_THRESHOLDS.critical)
    return 'critical'
  if (days < EXPIRE_THRESHOLDS.warning)
    return 'warning'
  if (days > EXPIRE_THRESHOLDS.long_term)
    return 'long_term'
  return 'normal'
}

/**
 * 获取过期时间的文本颜色类
 * @param expiredAt 过期时间
 * @returns Tailwind 文本颜色类
 */
export function getExpireTextClass(expiredAt: string | number | undefined, now = Date.now(), autoRenewal = false): string {
  const status = getExpireStatus(expiredAt, now)

  if (status === 'expired')
    return 'text-destructive'
  if (autoRenewal && (status === 'critical' || status === 'warning'))
    return 'text-emerald-600 dark:text-emerald-400'
  if (status === 'critical')
    return 'text-destructive'
  if (status === 'warning')
    return 'text-yellow-600 dark:text-yellow-400'
  if (status === 'long_term')
    return 'text-muted-foreground'
  return 'text-emerald-600 dark:text-emerald-400'
}

/**
 * 格式化节点剩余天数，使用原生主题的带符号短格式。
 */
export function formatRemainingDays(expiredAt: string | number | undefined, now = Date.now()): string {
  const days = getDaysUntilExpired(expiredAt, now)
  if (getExpireStatus(expiredAt, now) === 'long_term')
    return '长期'
  return `${days > 0
    ? '+'
    : ''}${days} 天`
}

/**
 * 获取过期时间的显示文本
 * @param expiredAt 过期时间
 * @param lang 语言
 * @returns 显示文本
 */
export function getExpireText(expiredAt: string | number | undefined, lang: 'zh-CN' | 'en-US' = 'zh-CN', now = Date.now()): string {
  const days = getDaysUntilExpired(expiredAt, now)
  const status = getExpireStatus(expiredAt, now)

  if (status === 'expired') {
    return lang === 'zh-CN'
      ? '已过期'
      : 'Expired'
  }

  if (status === 'long_term') {
    return lang === 'zh-CN'
      ? '长期'
      : 'Long-term'
  }

  if (new Date(expiredAt ?? '').getTime() - now < 86_400_000) {
    return lang === 'zh-CN'
      ? '不足 1 天'
      : 'Less than 1 day'
  }

  if (lang === 'zh-CN') {
    return `${days} 天`
  }
  return `${days} days`
}

/**
 * 解析标签字符串为标签列表
 * @param tags 标签字符串，用逗号或分号分隔
 * @returns 标签数组
 */
export function parseTags(tags: string | undefined): Array<{ text: string }> {
  return (tags || '')
    .split(TAG_SEPARATOR_REGEX)
    .map(tag => tag.trim())
    .filter(Boolean)
    .map(tag => ({
      text: tag.replace(TAG_COLOR_SUFFIX_REGEX, ''),
    }))
}

/**
 * 格式化价格显示
 * @param price 价格
 * @param currency 货币符号
 * @param lang 语言
 * @returns 价格显示文本
 */
export function formatPrice(price: number, currency: string = '￥', lang: 'zh-CN' | 'en-US' = 'zh-CN'): string {
  const numericPrice = Number(price)
  if (numericPrice === 0 || numericPrice === -1 || !Number.isFinite(numericPrice)) {
    return lang === 'zh-CN'
      ? '免费'
      : 'Free'
  }

  const symbol = getCurrencyDisplaySymbol(currency)
  return `${symbol}${numericPrice}`
}

const SHORT_BILLING_CYCLE_TEXTS: Record<Exclude<BillingCycleType, 'once' | 'custom'>, string> = {
  monthly: 'M',
  quarterly: 'Q',
  semi_annual: '6M',
  annual: 'Y',
  biennial: '2Y',
  triennial: '3Y',
  quadrennial: '4Y',
  quinquennial: '5Y',
}

function getBillingCycleShortText(billingCycle: number): string {
  const days = Number(billingCycle)
  if (days === -1 || days <= 0 || !Number.isFinite(days))
    return 'once'

  const cycleType = parseBillingCycleType(days)
  if (cycleType !== 'once' && cycleType !== 'custom')
    return SHORT_BILLING_CYCLE_TEXTS[cycleType]

  if (days % 365 === 0) {
    const years = days / 365
    return years === 1
      ? 'Y'
      : `${years}Y`
  }
  if (days % 30 === 0) {
    const months = days / 30
    return months === 1
      ? 'M'
      : `${months}M`
  }
  return `${days}D`
}

/**
 * 格式化价格和计费周期
 * @param price 价格
 * @param billingCycle 计费周期（天）
 * @param currency 货币符号
 * @param lang 语言
 * @returns 完整的价格显示文本
 */
export function formatPriceWithCycle(
  price: number,
  billingCycle: number,
  currency: string = '￥',
  lang: 'zh-CN' | 'en-US' = 'zh-CN',
): string {
  const priceText = formatPrice(price, currency, lang)
  const cycleText = getBillingCycleShortText(billingCycle)
  return Number(price) > 0
    ? `${priceText}/${cycleText}`
    : priceText
}
