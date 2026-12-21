import type { IconName, RecipeTag } from '@/types/content';

import type { RecipeMatch } from './recipeMatching';

/** Filtres de l’onglet Recettes. */
export type RecipeFilter =
  | 'all'
  | 'ready'
  | 'almost'
  | 'stock'
  | 'favorites'
  | 'mine'
  | 'quick'
  | 'vegetarien'
  | 'sans-four'
  | 'enfants'
  | 'batch'
  | 'dessert';

export const RECIPE_FILTERS: readonly { value: RecipeFilter; label: string; icon?: IconName }[] = [
  { value: 'all', label: 'Toutes' },
  { value: 'ready', label: 'Prêtes', icon: 'checkmark-done' },
  { value: 'almost', label: 'Il manque 1 ingrédient', icon: 'add-circle-outline' },
  { value: 'stock', label: 'Avec mes produits' },
  { value: 'favorites', label: 'Favoris', icon: 'heart' },
  { value: 'mine', label: 'Mes recettes', icon: 'create-outline' },
  { value: 'quick', label: '≤ 20 min', icon: 'time-outline' },
  { value: 'vegetarien', label: 'Végé', icon: 'leaf-outline' },
  { value: 'sans-four', label: 'Sans four', icon: 'flame-outline' },
  { value: 'enfants', label: 'Enfants', icon: 'happy-outline' },
  { value: 'batch', label: 'Se congèle', icon: 'snow-outline' },
  { value: 'dessert', label: 'Desserts', icon: 'ice-cream-outline' },
];

/** Durée maximale d’une recette « rapide ». */
export const QUICK_RECIPE_MINUTES = 20;

const TAG_FILTERS: ReadonlySet<RecipeFilter> = new Set<RecipeTag>(['vegetarien', 'sans-four', 'enfants', 'batch', 'dessert']);

/** « Prête » : tous les ingrédients indispensables sont dans le frigo. */
export const isReady = (match: RecipeMatch): boolean => match.coverage.total > 0 && match.coverage.have === match.coverage.total;

/** Il ne manque qu’un ingrédient indispensable : un passage rapide à l’épicerie suffit. */
export const isAlmostReady = (match: RecipeMatch): boolean => match.coverage.total > 1 && match.coverage.missing.length === 1;

/** La recette passe-t-elle le filtre choisi ? */
export function matchesRecipeFilter(match: RecipeMatch, filter: RecipeFilter, favorites: ReadonlySet<string>): boolean {
  const { recipe } = match;
  if (TAG_FILTERS.has(filter)) return recipe.tags.includes(filter as RecipeTag);
  switch (filter) {
    case 'ready':
      return isReady(match);
    case 'almost':
      return isAlmostReady(match);
    case 'stock':
      return match.coverage.have > 0 || match.urgentProducts.length + match.otherProducts.length > 0;
    case 'favorites':
      return favorites.has(recipe.id);
    case 'mine':
      return recipe.custom === true;
    case 'quick':
      return recipe.durationMinutes <= QUICK_RECIPE_MINUTES;
    default:
      return true;
  }
}
