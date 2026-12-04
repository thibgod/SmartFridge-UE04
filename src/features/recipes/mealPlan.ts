import { missingIngredients, type MissingIngredient } from '@/features/shopping/shoppingLogic';
import { householdEquivalents } from '@/features/shopping/restockPlan';
import type { Recipe } from '@/types/content';
import type { LocalDateString, Product } from '@/types/product';
import type { MealPlanEntry } from '@/types/recipeLog';
import type { Household } from '@/types/settings';
import type { ShoppingItem } from '@/types/shopping';
import { addDays, daysBetween, formatLongDateCapitalized, isValidLocalDate } from '@/utils/date';
import { normalizeText } from '@/utils/text';

/** Nombre de jours affichés dans « Ma semaine » (aujourd’hui compris). */
export const PLAN_DAYS = 7;
/** Repas prévus au plus par jour (midi, soir, et un dessert). */
export const MAX_MEALS_PER_DAY = 3;
export const PLAN_SERVINGS = { min: 1, max: 12 } as const;

/** Les jours du planning, à partir d’aujourd’hui. */
export function planDays(today: LocalDateString, count: number = PLAN_DAYS): LocalDateString[] {
  return Array.from({ length: count }, (_, index) => addDays(today, index));
}

/** « Aujourd’hui », « Demain », puis « Mercredi 2 décembre » (sans l’année). */
export function planDayLabel(day: LocalDateString, today: LocalDateString): string {
  const offset = daysBetween(today, day);
  if (offset === 0) return 'Aujourd’hui';
  if (offset === 1) return 'Demain';
  return formatLongDateCapitalized(day).replace(/\s\d{4}$/, '');
}

/**
 * Portions proposées pour une recette : la taille du foyer (un enfant compte 0,7 adulte, arrondi au-dessus),
 * sinon les portions de la recette.
 */
export function defaultPlanServings(household: Household | null, recipe: Recipe): number {
  const equivalents = householdEquivalents(household);
  const servings = equivalents === null ? recipe.servings : Math.ceil(equivalents - 0.001);
  return Math.min(PLAN_SERVINGS.max, Math.max(PLAN_SERVINGS.min, servings));
}

/** Repas des jours affichés (aujourd’hui et après), triés par jour puis par ordre d’ajout. */
export function upcomingMeals(plan: readonly MealPlanEntry[], today: LocalDateString): MealPlanEntry[] {
  const last = addDays(today, PLAN_DAYS - 1);
  return plan
    .filter((entry) => entry.day >= today && entry.day <= last)
    .sort((a, b) => a.day.localeCompare(b.day) || a.addedAt.localeCompare(b.addedAt));
}

/** Repas passés depuis plus d’une semaine : inutiles, on peut les effacer. */
export function stalePlanEntries(plan: readonly MealPlanEntry[], today: LocalDateString): MealPlanEntry[] {
  const limit = addDays(today, -7);
  return plan.filter((entry) => entry.day < limit);
}

export function canPlanOn(plan: readonly MealPlanEntry[], day: LocalDateString): boolean {
  return plan.filter((entry) => entry.day === day).length < MAX_MEALS_PER_DAY;
}

/** Entrée de planning valide (sauvegarde, base) ; null sinon. */
export function parseMealPlanEntry(raw: unknown, knownRecipeIds: ReadonlySet<string>): MealPlanEntry | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const entry = raw as Record<string, unknown>;
  if (typeof entry.id !== 'string' || !entry.id.trim()) return null;
  if (typeof entry.recipeId !== 'string' || !knownRecipeIds.has(entry.recipeId)) return null;
  if (typeof entry.day !== 'string' || !isValidLocalDate(entry.day)) return null;
  if (typeof entry.addedAt !== 'string' || Number.isNaN(Date.parse(entry.addedAt))) return null;
  const servings =
    typeof entry.servings === 'number' && Number.isFinite(entry.servings)
      ? Math.min(PLAN_SERVINGS.max, Math.max(PLAN_SERVINGS.min, Math.round(entry.servings)))
      : 2;
  return { id: entry.id.slice(0, 64), recipeId: entry.recipeId, day: entry.day, servings, addedAt: entry.addedAt };
}

const AMOUNT = /^(\d+(?:,\d+)?)(?:\s(.+))?$/;

/** « 200 g » + « 150 g » = « 350 g » ; unités différentes ou fractions : « ½ c. à s. + 1 c. à s. ». */
export function mergeQuantities(a: string, b: string): string {
  if (!a) return b;
  if (!b) return a;
  const left = AMOUNT.exec(a);
  const right = AMOUNT.exec(b);
  if (left && right && (left[2] ?? '') === (right[2] ?? '')) {
    const total = Number(left[1]!.replace(',', '.')) + Number(right[1]!.replace(',', '.'));
    const number = String(Math.round(total * 100) / 100).replace('.', ',');
    return left[2] ? `${number} ${left[2]}` : number;
  }
  return `${a} + ${b}`;
}

export interface PlanShopping {
  /** Ingrédients à acheter pour les repas prévus, quantités additionnées. */
  missing: MissingIngredient[];
  /** Repas pris en compte (aujourd’hui et après). */
  mealCount: number;
}

/**
 * Courses de la semaine : pour chaque repas prévu, les ingrédients indispensables qui ne sont ni au frigo
 * ni déjà sur la liste ; un même ingrédient demandé par plusieurs recettes n’apparaît qu’une fois.
 */
export function planShopping(
  meals: readonly MealPlanEntry[],
  recipes: ReadonlyMap<string, Recipe>,
  products: readonly Product[],
  items: readonly ShoppingItem[],
  now: Date = new Date(),
): PlanShopping {
  const byKey = new Map<string, MissingIngredient>();
  let mealCount = 0;
  for (const meal of meals) {
    const recipe = recipes.get(meal.recipeId);
    if (!recipe) continue;
    mealCount += 1;
    for (const ingredient of missingIngredients(recipe, products, items, now, meal.servings)) {
      const key = normalizeText(ingredient.name);
      const previous = byKey.get(key);
      byKey.set(
        key,
        previous ? { name: previous.name, quantity: mergeQuantities(previous.quantity, ingredient.quantity) } : ingredient,
      );
    }
  }
  return { missing: [...byKey.values()], mealCount };
}
