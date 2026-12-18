/**
 * Display text for course data. Values come only from the server response (no data the server did not send).
 * Prices show the site currency the server adds (`PublicCourseCard.currency`, e.g. 'USD' → "$10");
 * without it, only the number.
 */
import type { PublicCourseCard } from '../../lib/types.ts';
import { COMMON } from '../strings.ts';

function amount(value: number, currency = ''): string {
  const whole = Number.isInteger(value);
  try {
    const digits = { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: 2 };
    if (/^[A-Z]{3}$/.test(currency)) return new Intl.NumberFormat(undefined, { style: 'currency', currency, currencyDisplay: 'narrowSymbol', ...digits }).format(value);
    return new Intl.NumberFormat(undefined, digits).format(value);
  } catch {
    return whole ? String(value) : value.toFixed(2);
  }
}

export interface PriceText {
  /** "Free" or the price to pay now. */
  now: string;
  /** Old price when a sale price applies, else ''. */
  was: string;
}

export function priceText(card: Pick<PublicCourseCard, 'priceType' | 'price' | 'salePrice' | 'currency'>): PriceText {
  const c = card.currency ?? '';
  if (card.priceType !== 'paid' || !(card.price > 0)) return { now: COMMON.free, was: '' };
  const sale = card.salePrice;
  if (sale !== null && sale >= 0 && sale < card.price) return { now: sale === 0 ? COMMON.free : amount(sale, c), was: amount(card.price, c) };
  return { now: amount(card.price, c), was: '' };
}

export function levelText(level: PublicCourseCard['level']): string {
  return COMMON.levels[level] ?? COMMON.levels.all;
}
