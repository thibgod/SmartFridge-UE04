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

/** Avis personnel sur une recette : note et mémo (« moins de sel la prochaine fois »). */
export interface RecipeNote {
  recipeId: string;
  /** De 1 à 5 étoiles ; absente = pas encore notée. */
  rating?: number;
  memo?: string;
  updatedAt: string; // ISO
}
