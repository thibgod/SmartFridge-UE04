import { SUBSTITUTIONS } from '@/data/substitutions';
import type { Recipe, RecipeIngredient } from '@/types/content';
import type { Product } from '@/types/product';
import { headMatches, keywordTokens, parseFoodName } from '@/utils/foodName';
import { normalizeText } from '@/utils/text';

/** Mots-clés d’un ingrédient : la liste `match`, sinon son nom. */
const ingredientKeywords = (ingredient: RecipeIngredient): string[] => ingredient.match ?? [ingredient.name];

// Clé = l’objet recette : une recette perso modifiée est un nouvel objet, son cache repart de zéro.
const KEYWORDS = new WeakMap<Recipe, string[][]>();

/** Mots-clés (normalisés, mis en cache) qui relient une recette aux produits du frigo. */
export function recipeKeywords(recipe: Recipe): string[][] {
  let cached = KEYWORDS.get(recipe);
  if (!cached) {
    const all = new Set([...recipe.ingredients.flatMap(ingredientKeywords), ...(recipe.keywords ?? [])].map(normalizeText));
    cached = [...all].map(keywordTokens).filter((tokens) => tokens.length > 0);
    KEYWORDS.set(recipe, cached);
  }
  return cached;
}

/**
 * Premier produit qui correspond à l’ingrédient (aliment principal du nom) :
 * « Riz basmati » couvre le riz, « Petits pains au beurre » ne couvre pas le beurre.
 */
export function matchIngredient(ingredient: RecipeIngredient, products: readonly Product[]): Product | undefined {
  const keywords = ingredientKeywords(ingredient).map(keywordTokens);
  return products.find((product) => {
    const parsed = parseFoodName(product.name);
    return keywords.some((keyword) => headMatches(parsed, keyword));
  });
}

export interface RecipeCoverage {
  /** Ingrédients indispensables disponibles. */
  have: number;
  /** Nombre d’ingrédients indispensables (les facultatifs ne comptent pas). */
  total: number;
  missing: RecipeIngredient[];
}

/** Ce qu’il vous manque pour cuisiner la recette avec les produits encore bons. */
export function recipeCoverage(recipe: Recipe, freshProducts: readonly Product[]): RecipeCoverage {
  const required = recipe.ingredients.filter((ingredient) => !ingredient.optional);
  const missing = required.filter((ingredient) => !matchIngredient(ingredient, freshProducts));
  return { have: required.length - missing.length, total: required.length, missing };
}

const FRACTIONS: Record<string, string> = { '0.25': '¼', '0.5': '½', '0.75': '¾' };

/** Quantité recalculée pour un autre nombre de personnes, arrondie à une valeur pratique. */
export function scaleQuantity(ingredient: RecipeIngredient, factor: number): number | undefined {
  if (ingredient.qty === undefined) return undefined;
  const raw = ingredient.qty * factor;
  const unit = ingredient.unit ?? '';
  if (unit === 'g' || unit === 'ml') return raw < 50 ? Math.max(5, Math.round(raw / 5) * 5) : Math.round(raw / 10) * 10;
  if (unit === 'cl') return Math.max(1, Math.round(raw));
  if (unit === 'kg' || unit === 'l') return Math.round(raw * 4) / 4 || 0.25;
  // Pièces, cuillères, pots : au demi près, jamais zéro.
  return Math.max(0.5, Math.round(raw * 2) / 2);
}

function formatNumber(value: number): string {
  const whole = Math.floor(value);
  const fraction = FRACTIONS[(value - whole).toFixed(2).replace(/0$/, '')];
  if (fraction) return whole === 0 ? fraction : `${whole} ${fraction}`;
  return String(Math.round(value * 100) / 100).replace('.', ',');
}

export interface FormattedIngredient {
  /** « 200 g », « 3 », « ½ c. à s. » ; null si la quantité est libre. */
  amount: string | null;
  label: string;
}

/** Ingrédient affiché pour `servings` personnes (« 2 œufs », « 1 œuf », « 150 g de… » géré par le nom). */
export function formatIngredient(ingredient: RecipeIngredient, servings: number, baseServings: number): FormattedIngredient {
  const qty = scaleQuantity(ingredient, servings / baseServings);
  const name = qty !== undefined && qty <= 1 && !ingredient.unit && ingredient.one ? ingredient.one : ingredient.name;
  const base = ingredient.note ? `${name} (${ingredient.note})` : name;
  if (qty === undefined) return { amount: null, label: base };
  // « 250 g de farine », « 8 cl d’huile » : la préposition suit une unité, pas un nombre de pièces.
  const label = ingredient.unit ? `${/^[aeiouyhéèêâîœ]/i.test(base) ? 'd’' : 'de '}${base}` : base;
  const unit = ingredient.unit ? (qty > 1 && ingredient.unit === 'pot' ? 'pots' : ingredient.unit) : '';
  return { amount: unit ? `${formatNumber(qty)} ${unit}` : formatNumber(qty), label };
}

/** Texte d’un article de liste de courses : « 200 g », « 3 »… */
export function shoppingQuantity(ingredient: RecipeIngredient, servings: number, baseServings: number): string {
  return formatIngredient(ingredient, servings, baseServings).amount ?? '';
}

/** Durée à minuter repérée dans une étape (« 25 minutes », « 12 à 15 minutes » → la plus longue). */
export function stepTimerMinutes(step: string): number | null {
  const match = /(\d+)(?:\s*(?:à|-)\s*(\d+))?\s*(?:min\b|minutes?)/i.exec(step);
  if (match) return Number(match[2] ?? match[1]);
  const hours = /(\d+)\s*heures?/i.exec(step);
  return hours ? Number(hours[1]) * 60 : null;
}

/** Recherche dans le titre, la description et les ingrédients (sans accents). */
export function recipeMatchesQuery(recipe: Recipe, query: string): boolean {
  const needle = normalizeText(query);
  if (!needle) return true;
  const haystack = normalizeText(
    [recipe.title, recipe.description, ...recipe.ingredients.flatMap((i) => [i.name, i.note ?? '', ...(i.match ?? [])])].join(
      ' ',
    ),
  );
  return needle.split(' ').every((word) => haystack.includes(word));
}

/** Mots trop vagues pour relier un ingrédient à une étape (« légumes cuits ou crus »). */
const STEP_STOPWORDS = new Set([
  'ou',
  'et',
  'de',
  'du',
  'des',
  'la',
  'le',
  'les',
  'un',
  'une',
  'au',
  'aux',
  'en',
  'a',
  'd',
  'l',
  'cuit',
  'cuits',
  'cuite',
  'cuites',
  'cru',
  'crus',
  'frais',
  'fraiche',
  'rape',
  'rapee',
  'sec',
  'secs',
  'seche',
  'petit',
  'petits',
  'gros',
  'grosse',
  'reste',
  'restes',
  'veille',
  'bien',
  'mur',
  'murs',
  'mure',
  'mures',
]);

const words = (text: string) =>
  normalizeText(text)
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean);

/** « tomates » → « tomate », « choux » → « chou » : comparaison au singulier. */
const singular = (word: string) => (word.length > 3 && /[sx]$/.test(word) ? word.slice(0, -1) : word);

/**
 * Ingrédients cités dans une étape, pour afficher leur quantité sous l’étape en mode cuisine
 * (« Parsemez de fromage » → « 80 g de fromage râpé »). Un ingrédient correspond si l’un de ses
 * mots significatifs ou de ses produits (`match`) apparaît dans l’étape.
 */
export function ingredientsForStep(recipe: Recipe, step: string): RecipeIngredient[] {
  const stepWords = words(step).map(singular);
  const stepText = ` ${stepWords.join(' ')} `;
  return recipe.ingredients.filter((ingredient) => {
    const candidates = [...words(ingredient.name), ...words(ingredient.one ?? '')]
      .filter((word) => word.length > 2 && !STEP_STOPWORDS.has(word))
      .map((word) => [singular(word)]);
    const phrases = (ingredient.match ?? []).map((m) => words(m).map(singular)).filter((p) => p.length > 0);
    return [...candidates, ...phrases].some((phrase) => stepText.includes(` ${phrase.join(' ')} `));
  });
}

export interface IngredientSubstitute {
  name: string;
  note?: string;
  /** Produit du frigo qui convient déjà, s’il y en a un. */
  product?: Product;
}

/**
 * Remplacements possibles d’un ingrédient manquant, ceux qu’on a dans le frigo d’abord :
 * « Pas de crème ? Yaourt nature (vous en avez) ».
 */
export function substitutesFor(ingredient: RecipeIngredient, freshProducts: readonly Product[]): IngredientSubstitute[] {
  const names = [ingredient.name, ingredient.one ?? '', ...(ingredient.match ?? [])].map(normalizeText).filter(Boolean);
  const entry = SUBSTITUTIONS.find((sub) =>
    sub.keys.some((key) => names.some((name) => name === key || name.startsWith(`${key} `))),
  );
  if (!entry) return [];
  return entry.options
    .map((option) => {
      const product = matchIngredient({ name: option.name, match: option.match }, freshProducts);
      return { name: option.name, ...(option.note ? { note: option.note } : {}), ...(product ? { product } : {}) };
    })
    .sort((a, b) => Number(!!b.product) - Number(!!a.product));
}
