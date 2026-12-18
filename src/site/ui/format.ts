/**
 * Display text for course data. Values come only from the server response (no data the server did not send).
 * The price has no currency yet: the server sends a number only (`PublicCourseCard.price`). Paid courses
 * stay behind `PAID_COURSES_AVAILABLE` until chunk 033, which adds the site currency to the response.
 */
import type { PublicCourseCard } from '../../lib/types.ts';
import { COMMON } from '../strings.ts';

function amount(value: number): string {
  const whole = Number.isInteger(value);
  try {
    return new Intl.NumberFormat(undefined, { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: 2 }).format(value);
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

export function priceText(card: Pick<PublicCourseCard, 'priceType' | 'price' | 'salePrice'>): PriceText {
  if (card.priceType !== 'paid' || !(card.price > 0)) return { now: COMMON.free, was: '' };
  const sale = card.salePrice;
  if (sale !== null && sale >= 0 && sale < card.price) return { now: sale === 0 ? COMMON.free : amount(sale), was: amount(card.price) };
  return { now: amount(card.price), was: '' };
}

export function levelText(level: PublicCourseCard['level']): string {
  return COMMON.levels[level] ?? COMMON.levels.all;
}
