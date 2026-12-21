import { RECIPE_TAGS } from '@/constants/recipes';
import { guessCategory } from '@/services/images/foodImages';
import type { IconName, Recipe, RecipeDifficulty, RecipeIngredient, RecipeTag } from '@/types/content';
import type { ProductCategory } from '@/types/product';
import type { RecipeNote } from '@/types/recipeLog';
import { normalizeText } from '@/utils/text';

/** Les recettes créées par l’utilisateur ont un identifiant à part : jamais de collision avec les recettes intégrées. */
export const CUSTOM_RECIPE_PREFIX = 'perso-';

export const isCustomRecipeId = (id: string): boolean => id.startsWith(CUSTOM_RECIPE_PREFIX);

export const CUSTOM_RECIPE_LIMITS = {
  title: 80,
  description: 200,
  line: 160,
  ingredients: 30,
  steps: 20,
  tip: 300,
  memo: 500,
} as const;

/** Icônes proposées pour une recette perso. */
export const CUSTOM_RECIPE_ICONS: readonly IconName[] = [
  'restaurant-outline',
  'pizza-outline',
  'fish-outline',
  'egg-outline',
  'leaf-outline',
  'nutrition-outline',
  'cafe-outline',
  'ice-cream-outline',
  'beer-outline',
  'flame-outline',
];

/** Formulaire de création : ingrédients et étapes saisis une ligne à la fois. */
export interface CustomRecipeDraft {
  title: string;
  description: string;
  icon: IconName;
  durationMinutes: number;
  difficulty: RecipeDifficulty;
  servings: number;
  ingredientsText: string;
  stepsText: string;
  tags: RecipeTag[];
  tip: string;
}

export const EMPTY_DRAFT: CustomRecipeDraft = {
  title: '',
  description: '',
  icon: 'restaurant-outline',
  durationMinutes: 30,
  difficulty: 'facile',
  servings: 2,
  ingredientsText: '',
  stepsText: '',
  tags: [],
  tip: '',
};

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, Math.round(value)));

const lines = (text: string, max: number) =>
  text
    .split('\n')
    .map((line) => line.replace(/^\s*(?:[-•*]|\d+[.)])\s*/, '').trim())
    .filter(Boolean)
    .slice(0, max)
    .map((line) => line.slice(0, CUSTOM_RECIPE_LIMITS.line));

const UNITS = [
  'kg',
  'g',
  'mg',
  'l',
  'cl',
  'ml',
  'c. à s.',
  'c. à c.',
  'pot',
  'pots',
  'tranche',
  'tranches',
  'pincée',
  'pincées',
  'sachet',
  'sachets',
  'boîte',
  'boîtes',
  'gousse',
  'gousses',
];
const UNIT_ALIASES: Record<string, string> = {
  cas: 'c. à s.',
  'c.a.s': 'c. à s.',
  'c.à.s': 'c. à s.',
  cs: 'c. à s.',
  'cuillère à soupe': 'c. à s.',
  'cuilleres a soupe': 'c. à s.',
  cac: 'c. à c.',
  'c.a.c': 'c. à c.',
  'c.à.c': 'c. à c.',
  cc: 'c. à c.',
  'cuillère à café': 'c. à c.',
  'cuilleres a cafe': 'c. à c.',
};

/**
 * « 200 g de farine », « 3 œufs », « ½ oignon », « 1,5 l de lait », « sel » : quantité, unité et nom.
 * Ce qui ne se lit pas comme une quantité reste dans le nom (« selon vos restes »).
 */
export function parseIngredientLine(line: string): RecipeIngredient {
  let rest = line.trim();
  const optional = /\(facultatif\)\s*$/i.test(rest);
  if (optional) rest = rest.replace(/\(facultatif\)\s*$/i, '').trim();

  const fractions: Record<string, number> = { '½': 0.5, '¼': 0.25, '¾': 0.75 };
  const qtyMatch = /^(\d+(?:[.,]\d+)?|[½¼¾])(?:\s*(?:\/\s*(\d+)))?\s*/.exec(rest);
  let qty: number | undefined;
  if (qtyMatch) {
    const raw = qtyMatch[1] ?? '';
    qty = fractions[raw] ?? Number(raw.replace(',', '.'));
    if (qtyMatch[2]) qty /= Number(qtyMatch[2]);
    rest = rest.slice(qtyMatch[0].length);
  }

  let unit: string | undefined;
  if (qty !== undefined) {
    const lower = normalizeText(rest);
    const alias = Object.keys(UNIT_ALIASES).find((key) => lower.startsWith(`${normalizeText(key)} `));
    if (alias) {
      unit = UNIT_ALIASES[alias];
      rest = rest.slice(alias.length);
    } else {
      const found = UNITS.find((u) => lower.startsWith(`${normalizeText(u)} `));
      if (found) {
        unit = found.replace(/s$/, '') === 'pot' ? 'pot' : found;
        rest = rest.slice(found.length);
      }
    }
    // « de farine », « d’huile » : la préposition est remise à l’affichage.
    if (unit) rest = rest.replace(/^\s*(?:de\s+|d[’'])/i, '');
  }

  const name = rest.trim() || line.trim();
  return {
    name: name.slice(0, CUSTOM_RECIPE_LIMITS.line),
    ...(qty !== undefined && Number.isFinite(qty) && qty > 0 ? { qty: Math.round(qty * 100) / 100 } : {}),
    ...(unit ? { unit } : {}),
    ...(optional ? { optional: true } : {}),
  };
}

/** Ligne de formulaire équivalente à un ingrédient (pour modifier une recette perso). */
export function ingredientToLine(ingredient: RecipeIngredient): string {
  const qty = ingredient.qty !== undefined ? String(ingredient.qty).replace('.', ',') : '';
  const unit = ingredient.unit
    ? ` ${ingredient.unit} ${/^[aeiouyhéèêâîœ]/i.test(ingredient.name) ? 'd’' : 'de '}`
    : qty
      ? ' '
      : '';
  return `${qty}${unit}${ingredient.name}${ingredient.optional ? ' (facultatif)' : ''}`.trim();
}

export function draftFromRecipe(recipe: Recipe): CustomRecipeDraft {
  return {
    title: recipe.title,
    description: recipe.description,
    icon: recipe.icon,
    durationMinutes: recipe.durationMinutes,
    difficulty: recipe.difficulty,
    servings: recipe.servings,
    ingredientsText: recipe.ingredients.map(ingredientToLine).join('\n'),
    stepsText: recipe.steps.join('\n'),
    tags: [...recipe.tags],
    tip: recipe.tip ?? '',
  };
}

export type DraftErrors = Partial<Record<'title' | 'ingredientsText' | 'stepsText', string>>;

export function validateDraft(draft: CustomRecipeDraft): DraftErrors {
  const errors: DraftErrors = {};
  if (!draft.title.trim()) errors.title = 'Donnez un nom à votre recette.';
  if (lines(draft.ingredientsText, CUSTOM_RECIPE_LIMITS.ingredients).length === 0) {
    errors.ingredientsText = 'Ajoutez au moins un ingrédient, un par ligne.';
  }
  if (lines(draft.stepsText, CUSTOM_RECIPE_LIMITS.steps).length === 0) errors.stepsText = 'Décrivez au moins une étape.';
  return errors;
}

/** Catégories devinées depuis les ingrédients : elles départagent le classement anti-gaspi. */
const categoriesFor = (ingredients: readonly RecipeIngredient[]): ProductCategory[] => [
  ...new Set(ingredients.map((ingredient) => guessCategory(ingredient.name)).filter((c): c is ProductCategory => !!c)),
];

/** Recette prête à enregistrer. */
export function buildCustomRecipe(draft: CustomRecipeDraft, id: string, parsed?: RecipeIngredient[]): Recipe {
  const ingredients = parsed ?? lines(draft.ingredientsText, CUSTOM_RECIPE_LIMITS.ingredients).map(parseIngredientLine);
  const categories = categoriesFor(ingredients);
  const tip = draft.tip.trim().slice(0, CUSTOM_RECIPE_LIMITS.tip);
  return {
    id,
    title: draft.title.trim().slice(0, CUSTOM_RECIPE_LIMITS.title),
    description: draft.description.trim().slice(0, CUSTOM_RECIPE_LIMITS.description),
    icon: CUSTOM_RECIPE_ICONS.includes(draft.icon) ? draft.icon : 'restaurant-outline',
    durationMinutes: clamp(draft.durationMinutes || 30, 1, 24 * 60),
    difficulty: draft.difficulty === 'moyen' ? 'moyen' : 'facile',
    servings: clamp(draft.servings || 2, 1, 20),
    ingredients,
    steps: lines(draft.stepsText, CUSTOM_RECIPE_LIMITS.steps),
    tags: draft.tags.filter((tag) => tag in RECIPE_TAGS),
    ...(tip ? { tip } : {}),
    categories,
    custom: true,
  };
}

const isString = (value: unknown): value is string => typeof value === 'string';

/**
 * Recette perso relue depuis la base ou une sauvegarde : on ne garde que des champs sûrs,
 * ou rien si l’essentiel manque.
 */
export function parseCustomRecipe(raw: unknown): Recipe | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const data = raw as Record<string, unknown>;
  if (!isString(data.id) || !isCustomRecipeId(data.id) || !isString(data.title)) return null;
  const ingredients: RecipeIngredient[] = [];
  for (const item of Array.isArray(data.ingredients) ? data.ingredients.slice(0, CUSTOM_RECIPE_LIMITS.ingredients) : []) {
    if (typeof item !== 'object' || item === null) continue;
    const i = item as Record<string, unknown>;
    if (!isString(i.name) || !i.name.trim()) continue;
    ingredients.push({
      name: i.name.slice(0, CUSTOM_RECIPE_LIMITS.line),
      ...(typeof i.qty === 'number' && Number.isFinite(i.qty) && i.qty > 0 ? { qty: i.qty } : {}),
      ...(isString(i.unit) && i.unit ? { unit: i.unit.slice(0, 16) } : {}),
      ...(i.optional === true ? { optional: true } : {}),
    });
  }
  const steps = (Array.isArray(data.steps) ? data.steps : []).filter(isString).slice(0, CUSTOM_RECIPE_LIMITS.steps);
  if (ingredients.length === 0 || steps.length === 0) return null;
  const draft: CustomRecipeDraft = {
    title: data.title,
    description: isString(data.description) ? data.description : '',
    icon: (isString(data.icon) ? data.icon : 'restaurant-outline') as IconName,
    durationMinutes: typeof data.durationMinutes === 'number' ? data.durationMinutes : 30,
    difficulty: data.difficulty === 'moyen' ? 'moyen' : 'facile',
    servings: typeof data.servings === 'number' ? data.servings : 2,
    ingredientsText: '',
    stepsText: steps.join('\n'),
    tags: (Array.isArray(data.tags) ? data.tags : []).filter(isString) as RecipeTag[],
    tip: isString(data.tip) ? data.tip : '',
  };
  const recipe = buildCustomRecipe(draft, data.id.slice(0, 64), ingredients);
  return recipe.title ? recipe : null;
}

/** Avis relu depuis une sauvegarde : note entière de 1 à 5, mémo raccourci. */
export function parseRecipeNote(raw: unknown): RecipeNote | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const data = raw as Record<string, unknown>;
  if (!isString(data.recipeId) || !data.recipeId.trim()) return null;
  const rating = typeof data.rating === 'number' ? Math.round(data.rating) : undefined;
  const memo = isString(data.memo) ? data.memo.trim().slice(0, CUSTOM_RECIPE_LIMITS.memo) : '';
  const validRating = rating !== undefined && rating >= 1 && rating <= 5 ? rating : undefined;
  if (validRating === undefined && !memo) return null;
  return {
    recipeId: data.recipeId.slice(0, 64),
    ...(validRating !== undefined ? { rating: validRating } : {}),
    ...(memo ? { memo } : {}),
    updatedAt: isString(data.updatedAt) && !Number.isNaN(Date.parse(data.updatedAt)) ? data.updatedAt : new Date(0).toISOString(),
  };
}
