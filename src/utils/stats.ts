import type { LocalDateString, Product } from '@/types/product';
import type { AverageComparison, WasteStats } from '@/types/stats';

import { daysBetween, isValidLocalDate, toLocalDateString } from './date';
import { DEFAULT_URGENT_THRESHOLD } from './expiry';
import { isValidPrice, toCents } from './price';
import { REFERENCE_SETTINGS, lostCentsOf, referenceRates } from './reference';

/**
 * Part des courses alimentaires jetée par un foyer moyen, en valeur.
 * Ordre de grandeur prudent tiré de deux sources concordantes :
 * - WRAP / Defra (Royaume-Uni, 2021-2022) : environ 15 % des aliments achetés finissent à la poubelle ;
 * - ADEME (France) : environ 29 kg et 108 € jetés par personne et par an à la maison.
 * L’objectif est de situer l’utilisateur, pas de faire une mesure exacte. C’est le point de départ des taux
 * de référence par catégorie (`REFERENCE_SETTINGS`, utils/reference.ts).
 */
export const AVERAGE_WASTE_SHARE = 0.15;
/** Écart (en points) en dessous duquel on se dit « dans la moyenne ». */
const SIMILAR_MARGIN = 0.02;

/**
 * Montants d’un produit clôturé. Un produit jeté après en avoir mangé une partie
 * (« il en restait ½ ») ne compte comme perdu que pour la part restante.
 * `eatenCents` est la valeur mangée : ce n’est pas une économie (on l’aurait mangé de toute façon).
 */
export function closedAmounts(product: Product): { eatenCents: number; lostCents: number } {
  const cents = toCents(product.price);
  if (product.status === 'consumed') return { eatenCents: cents, lostCents: 0 };
  if (product.status !== 'discarded') return { eatenCents: 0, lostCents: 0 };
  const lostCents = lostCentsOf(product);
  return { eatenCents: cents - lostCents, lostCents };
}

/**
 * « Sauvé de justesse » : consommé alors qu’il restait au plus `urgentThreshold` jours avant la date
 * (ou après la date). C’est ce produit-là que l’app a aidé à ne pas jeter.
 */
export function isRescued(product: Product, urgentThreshold: number = DEFAULT_URGENT_THRESHOLD): boolean {
  if (product.status !== 'consumed' || !isValidLocalDate(product.expiresAt)) return false;
  const closed = new Date(product.closedAt ?? product.updatedAt);
  if (Number.isNaN(closed.getTime())) return false;
  return daysBetween(toLocalDateString(closed), product.expiresAt) <= urgentThreshold;
}

/**
 * Assez d’achats suivis pour afficher « Économisés » (même seuil qu’un trimestre de référence) : en dessous,
 * un seul produit jeté donnerait un montant au hasard qui décourage sans rien dire des habitudes.
 */
export const hasEnoughSavingsData = (stats: WasteStats): boolean => stats.trackedCents >= REFERENCE_SETTINGS.minQuarterCents;

/** Situe l’utilisateur par rapport à sa référence (foyer moyen au départ) ; null sans produit au prix connu. */
export function compareToAverage(stats: WasteStats): AverageComparison | null {
  if (stats.wasteShare === null || stats.referenceShare === null) return null;
  const gap = stats.wasteShare - stats.referenceShare;
  return {
    share: stats.wasteShare,
    averageShare: stats.referenceShare,
    avoidedCents: stats.avoidedCents,
    adapted: stats.referenceAdapted,
    verdict: Math.abs(gap) < SIMILAR_MARGIN ? 'similar' : gap < 0 ? 'better' : 'worse',
  };
}

/**
 * Statistiques des produits `products`. Les taux de référence sont calculés sur tout l’historique `history`
 * (par défaut les mêmes produits) : une période filtrée garde ainsi les taux du trimestre de chaque produit.
 */
export function computeWasteStats(
  products: readonly Product[],
  urgentThreshold: number = DEFAULT_URGENT_THRESHOLD,
  history: readonly Product[] = products,
): WasteStats {
  const rateOf = referenceRates(history);
  // Somme exacte de prix × taux, arrondie une seule fois (arrondir produit par produit ferait dériver le total).
  let referenceCents = 0;
  let referenceAdapted = false;
  let consumedCount = 0;
  let discardedCount = 0;
  let eatenCents = 0;
  let lostCents = 0;
  let rescuedCount = 0;
  let rescuedCents = 0;
  let unpricedCount = 0;

  for (const product of products) {
    if (product.status === 'active') continue;
    const priced = isValidPrice(product.price);
    if (!priced) unpricedCount += 1;

    const amounts = closedAmounts(product);
    eatenCents += amounts.eatenCents;
    lostCents += amounts.lostCents;
    const rate = rateOf(product);
    referenceCents += toCents(product.price) * rate;
    if (priced && rate !== REFERENCE_SETTINGS.universal[product.category]) referenceAdapted = true;
    if (product.status === 'consumed') consumedCount += 1;
    else discardedCount += 1;
    if (isRescued(product, urgentThreshold)) {
      rescuedCount += 1;
      rescuedCents += amounts.eatenCents;
    }
  }

  const closedCount = consumedCount + discardedCount;
  const trackedCents = eatenCents + lostCents;
  return {
    consumedCount,
    discardedCount,
    closedCount,
    wasteRate: closedCount > 0 ? discardedCount / closedCount : null,
    eatenCents,
    lostCents,
    trackedCents,
    wasteShare: trackedCents > 0 ? lostCents / trackedCents : null,
    avoidedCents: Math.round(referenceCents) - lostCents,
    referenceShare: trackedCents > 0 ? referenceCents / trackedCents : null,
    referenceAdapted,
    rescuedCount,
    rescuedCents,
    unpricedCount,
  };
}

/** Historique trié du plus récent au plus ancien. */
export function selectHistory(products: readonly Product[]): Product[] {
  return products
    .filter((p) => p.status !== 'active')
    .sort((a, b) => (b.closedAt ?? b.updatedAt).localeCompare(a.closedAt ?? a.updatedAt));
}

export function formatPercent(rate: number | null): string {
  if (rate === null) return '—';
  return `${Math.round(rate * 100)} %`;
}

export type StatsPeriod = '30d' | '6m' | 'all';

const PERIOD_DAYS: Record<Exclude<StatsPeriod, 'all'>, number> = { '30d': 30, '6m': 183 };

const closedDate = (product: Product): Date => new Date(product.closedAt ?? product.updatedAt);

/** Produits clôturés pendant la période choisie (les produits actifs sont exclus). */
export function filterClosedByPeriod(products: readonly Product[], period: StatsPeriod, now: Date = new Date()): Product[] {
  const closed = products.filter((p) => p.status !== 'active');
  if (period === 'all') return closed;
  const since = now.getTime() - PERIOD_DAYS[period] * 86_400_000;
  return closed.filter((p) => closedDate(p).getTime() >= since);
}

export interface MonthBucket {
  /** AAAA-MM */
  key: string;
  /** « oct. » */
  label: string;
  /** « octobre 2026 » */
  longLabel: string;
  consumed: number;
  discarded: number;
}

const shortMonth = new Intl.DateTimeFormat('fr-FR', { month: 'short' });
const longMonth = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' });
const monthKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;

/** Consommés / jetés par mois (heure locale), du plus ancien au mois en cours. */
export function monthlyBreakdown(products: readonly Product[], months = 6, now: Date = new Date()): MonthBucket[] {
  const buckets: MonthBucket[] = [];
  for (let offset = months - 1; offset >= 0; offset -= 1) {
    const date = new Date(now.getFullYear(), now.getMonth() - offset, 1);
    buckets.push({
      key: monthKey(date),
      label: shortMonth.format(date),
      longLabel: longMonth.format(date),
      consumed: 0,
      discarded: 0,
    });
  }
  const byKey = new Map(buckets.map((b) => [b.key, b]));
  for (const product of products) {
    if (product.status === 'active') continue;
    const bucket = byKey.get(monthKey(closedDate(product)));
    if (!bucket) continue;
    if (product.status === 'consumed') bucket.consumed += 1;
    else bucket.discarded += 1;
  }
  return buckets;
}

export interface CategoryWaste {
  category: Product['category'];
  count: number;
  lostCents: number;
}

/** Produits jetés par catégorie, du plus gaspillé au moins gaspillé. */
export function wasteByCategory(products: readonly Product[]): CategoryWaste[] {
  const map = new Map<Product['category'], CategoryWaste>();
  for (const product of products) {
    if (product.status !== 'discarded') continue;
    const entry = map.get(product.category) ?? { category: product.category, count: 0, lostCents: 0 };
    entry.count += 1;
    entry.lostCents += closedAmounts(product).lostCents;
    map.set(product.category, entry);
  }
  return [...map.values()].sort((a, b) => b.count - a.count || b.lostCents - a.lostCents);
}

export interface PeriodComparison {
  current: WasteStats;
  /** Période précédente de même durée (null pour « depuis le début »). */
  previous: WasteStats | null;
}

/** Statistiques de la période et de la période précédente, pour afficher des tendances. */
export function comparePeriods(
  products: readonly Product[],
  period: StatsPeriod,
  now: Date = new Date(),
  urgentThreshold: number = DEFAULT_URGENT_THRESHOLD,
): PeriodComparison {
  const current = computeWasteStats(filterClosedByPeriod(products, period, now), urgentThreshold, products);
  if (period === 'all') return { current, previous: null };
  const days = PERIOD_DAYS[period];
  const end = now.getTime() - days * 86_400_000;
  const start = end - days * 86_400_000;
  const previousItems = products.filter((p) => {
    if (p.status === 'active') return false;
    const t = closedDate(p).getTime();
    return t >= start && t < end;
  });
  return { current, previous: previousItems.length > 0 ? computeWasteStats(previousItems, urgentThreshold, products) : null };
}

/** Score anti-gaspi : part des produits consommés (0 à 100), null sans historique. */
export function antiWasteScore(stats: WasteStats): number | null {
  return stats.wasteRate === null ? null : Math.round((1 - stats.wasteRate) * 100);
}

export interface DiscardedName {
  name: string;
  count: number;
  category: Product['category'];
}

/** Produits le plus souvent jetés (au moins 2 fois), pour des conseils ciblés. */
export function repeatedlyDiscarded(products: readonly Product[], limit = 3): DiscardedName[] {
  const groups = new Map<string, DiscardedName>();
  for (const product of products) {
    if (product.status !== 'discarded') continue;
    const key = product.name.trim().toLowerCase();
    const group = groups.get(key) ?? { name: product.name.trim(), count: 0, category: product.category };
    group.count += 1;
    groups.set(key, group);
  }
  return [...groups.values()]
    .filter((g) => g.count >= 2)
    .sort((a, b) => b.count - a.count)
    .slice(0, limit);
}

export interface MonthlyAmounts {
  key: string;
  consumedCents: number;
  discardedCents: number;
}

/** Montants consommés / jetés par mois, alignés sur monthlyBreakdown. */
export function monthlyAmounts(products: readonly Product[], months = 6, now: Date = new Date()): MonthlyAmounts[] {
  const buckets = monthlyBreakdown([], months, now).map((m) => ({ key: m.key, consumedCents: 0, discardedCents: 0 }));
  const byKey = new Map(buckets.map((b) => [b.key, b]));
  for (const product of products) {
    if (product.status === 'active') continue;
    const bucket = byKey.get(monthKey(closedDate(product)));
    if (!bucket) continue;
    const amounts = closedAmounts(product);
    bucket.consumedCents += amounts.eatenCents;
    bucket.discardedCents += amounts.lostCents;
  }
  return buckets;
}

/** Au-delà de ce nombre de jours après la date, un produit encore « au frigo » est sans doute oublié. */
export const FORGOTTEN_AFTER_DAYS = 7;

/**
 * Produits encore « au frigo » mais périmés depuis plus de `afterDays` jours : sans doute jetés sans être
 * marqués. Le Bilan ne peut pas les compter (ni perdus, ni mangés) : on le signale plutôt que de deviner.
 */
export function forgottenProducts(
  products: readonly Product[],
  today: LocalDateString,
  afterDays: number = FORGOTTEN_AFTER_DAYS,
): Product[] {
  return products.filter(
    (product) =>
      product.status === 'active' && isValidLocalDate(product.expiresAt) && daysBetween(product.expiresAt, today) > afterDays,
  );
}
