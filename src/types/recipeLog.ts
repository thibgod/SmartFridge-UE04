import type { LocalDateString } from '@/types/product';

export interface CookedEntry {
  id: string;
  recipeId: string;
  cookedAt: string; // ISO
  /** Produits du frigo marqués consommés à cette occasion. */
  savedCount: number;
}

export interface RecipeStats {
  timesCooked: number;
  lastCookedAt?: string;
}

/** Repas prévu dans « Ma semaine ». */
export interface MealPlanEntry {
  id: string;
  recipeId: string;
  /** Jour du repas (AAAA-MM-JJ, heure locale). */
  day: LocalDateString;
  /** Nombre de personnes : les quantités des courses suivent. */
  servings: number;
  addedAt: string; // ISO
}
