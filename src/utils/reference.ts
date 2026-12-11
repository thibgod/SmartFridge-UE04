import type { Product, ProductCategory } from '@/types/product';

import { toCents } from './price';
import { remainingShare } from './remaining';

/**
 * Taux de référence : part des courses qu’on « aurait normalement jetée ». Une économie n’est jamais le prix
 * d’un aliment mangé, seulement le gaspillage évité par rapport à cette référence :
 *   économie d’un produit = prix × (r − part jetée)   (négative si on jette plus que la référence).
 *
 * La référence part d’un foyer moyen par catégorie, puis suit les progrès de l’utilisateur, trimestre par trimestre.
 * Elle ne bouge que sur un nouveau record (le premier trimestre sert de repère) :
 * - meilleur trimestre battu d’au moins `minGain` : r baisse d’une partie du progrès (`fallSpeed`) ;
 * - pire trimestre dépassé d’au moins `minGain`, et au-dessus de r : r remonte lentement (`riseSpeed`) ;
 * - sinon (stable, même irrégulier) : r ne bouge pas, les économies restent les mêmes. Comparer au seul trimestre
 *   d’avant ferait baisser r à chaque « bon » trimestre d’un foyer irrégulier (effet cliquet), et remonter r chaque
 *   trimestre chez un gros gaspilleur stable (ses pertes seraient peu à peu « pardonnées »).
 * Chaque trimestre garde son taux : les économies passées ne changent plus avec le temps (seulement si l’on corrige
 * l’historique, par exemple un prix).
 */
export interface ReferenceSettings {
  /** Taux de départ (foyer moyen) par catégorie, entre 0 et 1. */
  universal: Record<ProductCategory, number>;
  /** Part du progrès d’un trimestre reportée sur la référence (baisse). */
  fallSpeed: number;
  /** Vitesse de remontée quand on jette plus que la référence. */
  riseSpeed: number;
  /** Plancher de la référence. */
  floor: number;
  /** Écart minimal (en points) avec le meilleur ou le pire trimestre pour parler de record ; en dessous, « stable ». */
  minGain: number;
  /** Valeur suivie minimale d’un trimestre pour qu’il compte (évite qu’un seul produit fasse bouger la référence). */
  minQuarterCents: number;
}

/**
 * Taux de départ : WRAP / Defra (Royaume-Uni, 2021-2022) et ADEME (France) donnent environ 15 % des courses
 * alimentaires jetées à la maison. Faute de source fiable par catégorie (belge si possible), toutes partent de
 * cette valeur prudente : à affiner catégorie par catégorie quand une source est validée par l’équipe.
 */
export const REFERENCE_SETTINGS: ReferenceSettings = {
  universal: {
    fruits_legumes: 0.15,
    viande_poisson: 0.15,
    produits_laitiers: 0.15,
    feculents: 0.15,
    plats_prepares: 0.15,
    autre: 0.15,
  },
  fallSpeed: 0.25,
  riseSpeed: 0.1,
  floor: 0.02,
  minGain: 0.02,
  minQuarterCents: 5_000,
};

const closedDate = (product: Product) => new Date(product.closedAt ?? product.updatedAt);

/** Trimestre civil local, numéroté en continu (année × 4 + trimestre) pour parcourir les trimestres vides. */
export const quarterIndex = (date: Date): number => date.getFullYear() * 4 + Math.floor(date.getMonth() / 3);

/** Valeur jetée d’un produit clôturé, en centimes (un fond jeté ne compte que pour la part restante). */
export function lostCentsOf(product: Product): number {
  return product.status === 'discarded' ? Math.round(toCents(product.price) * remainingShare(product.remaining)) : 0;
}

/** Économie d’un produit clôturé pour un taux de référence donné : prix × r − valeur jetée, en centimes. */
export function productSavingsCents(product: Product, rate: number): number {
  if (product.status === 'active') return 0;
  return Math.round(toCents(product.price) * rate) - lostCentsOf(product);
}

/** Référence d’une catégorie et records de l’utilisateur (meilleur et pire trimestre, null avant le premier). */
export interface ReferenceLevel {
  rate: number;
  best: number | null;
  worst: number | null;
}

const clampRate = (rate: number, settings: ReferenceSettings) => Math.min(1, Math.max(settings.floor, rate));

/** Référence et records après un trimestre observé (`share` = valeur jetée ÷ valeur achetée). */
export function nextLevel(level: ReferenceLevel, share: number, settings = REFERENCE_SETTINGS): ReferenceLevel {
  const { rate, best, worst } = level;
  if (best === null || worst === null) return { rate, best: share, worst: share };
  if (share <= best - settings.minGain) {
    return { rate: clampRate(rate - settings.fallSpeed * (best - share), settings), best: share, worst };
  }
  if (share >= worst + settings.minGain && share > rate) {
    return { rate: clampRate(rate + settings.riseSpeed * (share - rate), settings), best, worst: share };
  }
  return level;
}

/**
 * Taux de référence de chaque produit, calculé sur tout l’historique (`history`) : renvoie une fonction
 * produit → taux du trimestre et de la catégorie où il a été clôturé.
 */
export function referenceRates(history: readonly Product[], settings = REFERENCE_SETTINGS): (product: Product) => number {
  // Valeur suivie et jetée par catégorie et par trimestre (produits clôturés au prix connu).
  const totals = new Map<ProductCategory, Map<number, { tracked: number; lost: number }>>();
  for (const product of history) {
    const cents = toCents(product.price);
    if (product.status === 'active' || cents <= 0) continue;
    const quarters = totals.get(product.category) ?? new Map<number, { tracked: number; lost: number }>();
    const q = quarterIndex(closedDate(product));
    const entry = quarters.get(q) ?? { tracked: 0, lost: 0 };
    entry.tracked += cents;
    entry.lost += lostCentsOf(product);
    quarters.set(q, entry);
    totals.set(product.category, quarters);
  }

  const rates = new Map<string, number>();
  // Après le dernier trimestre connu, on garde la référence obtenue (et non le taux de départ).
  const after = new Map<ProductCategory, { from: number; rate: number }>();
  for (const [category, quarters] of totals) {
    const keys = [...quarters.keys()];
    let level: ReferenceLevel = { rate: settings.universal[category], best: null, worst: null };
    const last = Math.max(...keys);
    for (let q = Math.min(...keys); q <= last; q += 1) {
      rates.set(`${category}|${q}`, level.rate);
      const entry = quarters.get(q);
      // Un trimestre trop petit ne compte pas (ni pour la référence ni pour les records).
      if (entry && entry.tracked >= settings.minQuarterCents) level = nextLevel(level, entry.lost / entry.tracked, settings);
    }
    after.set(category, { from: last + 1, rate: level.rate });
  }
  return (product) => {
    const q = quarterIndex(closedDate(product));
    const known = rates.get(`${product.category}|${q}`);
    if (known !== undefined) return known;
    const next = after.get(product.category);
    return next && q >= next.from ? next.rate : settings.universal[product.category];
  };
}
