import { z } from 'zod';

import i18n from '../i18n';

const t = (k: string, o?: Record<string, unknown>) => i18n.t(k, o) as string;

export const phoneSchema = () => z.string().trim().regex(/^[0-9]{10}$/, { message: t('validation.phone') });
export const requiredText = () => z.string().trim().min(1, { message: t('common.required') });
export const optionalEmail = () =>
  z
    .string()
    .trim()
    .refine((v) => v === '' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), { message: t('validation.email') });

/** Numbers live in text inputs; '' means not filled. */
export function numberText(opts: { min?: number; max?: number; positive?: boolean; integer?: boolean } = {}) {
  return z.string().superRefine((v, ctx) => {
    if (v === '' || v === undefined || v === null) return;
    const n = Number(v);
    if (Number.isNaN(n)) return ctx.addIssue({ code: 'custom', message: t('validation.number') });
    if (opts.positive && n <= 0) return ctx.addIssue({ code: 'custom', message: t('validation.positive') });
    if (opts.min !== undefined && n < opts.min) return ctx.addIssue({ code: 'custom', message: t('validation.min', { min: opts.min }) });
    if (opts.max !== undefined && n > opts.max) return ctx.addIssue({ code: 'custom', message: t('validation.max', { max: opts.max }) });
    if (opts.integer && !Number.isInteger(n)) ctx.addIssue({ code: 'custom', message: t('validation.number') });
  });
}

/** Keeps only digits and one decimal point while typing. */
export function cleanNumber(text: string, allowNegative = false) {
  let out = text.replace(allowNegative ? /[^0-9.-]/g : /[^0-9.]/g, '');
  const [head, ...rest] = out.split('.');
  out = rest.length ? `${head}.${rest.join('')}` : head;
  if (allowNegative) out = out.replace(/(?!^)-/g, '');
  return out;
}
