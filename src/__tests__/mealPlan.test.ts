import { RECIPES } from '@/data/recipes';
import {
  canPlanOn,
  defaultPlanServings,
  MAX_MEALS_PER_DAY,
  mergeQuantities,
  parseMealPlanEntry,
  planDayLabel,
  planDays,
  planShopping,
  stalePlanEntries,
  upcomingMeals,
} from '@/features/recipes/mealPlan';
import { buildBackup, parseBackup } from '@/services/backup/format';
import type { Recipe } from '@/types/content';
import type { Product } from '@/types/product';
import type { MealPlanEntry } from '@/types/recipeLog';
import { DEFAULT_SETTINGS } from '@/types/settings';

const NOW = new Date(2026, 10, 30, 10);
const TODAY = '2026-11-30';

const recipe = (overrides: Partial<Recipe>): Recipe => ({
  id: 'test',
  title: 'Recette',
  description: '',
  icon: 'restaurant-outline',
  durationMinutes: 20,
  difficulty: 'facile',
  servings: 2,
  ingredients: [],
  steps: [],
  tags: [],
  categories: [],
  ...overrides,
});

const meal = (overrides: Partial<MealPlanEntry>): MealPlanEntry => ({
  id: 'm',
  recipeId: 'test',
  day: TODAY,
  servings: 2,
  addedAt: '2026-11-29T08:00:00.000Z',
  ...overrides,
});

const product = (overrides: Partial<Product>): Product => ({
  id: 'p',
  name: 'Produit',
  category: 'autre',
  quantity: '1',
  expiresAt: '2026-12-10',
  location: 'frigo',
  source: 'manual',
  status: 'active',
  addedAt: '2026-11-20T08:00:00.000Z',
  updatedAt: '2026-11-20T08:00:00.000Z',
  ...overrides,
});

describe('jours du planning', () => {
  it('affiche 7 jours à partir d’aujourd’hui, mois suivant compris', () => {
    const days = planDays(TODAY);
    expect(days).toHaveLength(7);
    expect(days[0]).toBe('2026-11-30');
    expect(days[1]).toBe('2026-12-01');
    expect(days[6]).toBe('2026-12-06');
  });

  it('nomme les jours sans l’année', () => {
    expect(planDayLabel('2026-11-30', TODAY)).toBe('Aujourd’hui');
    expect(planDayLabel('2026-12-01', TODAY)).toBe('Demain');
    expect(planDayLabel('2026-12-02', TODAY)).toBe('Mercredi 2 décembre');
  });
});

describe('portions proposées', () => {
  it('suit la taille du foyer, un enfant comptant 0,7 adulte', () => {
    const r = recipe({ servings: 4 });
    expect(defaultPlanServings({ adults: 2, children: 0 }, r)).toBe(2);
    expect(defaultPlanServings({ adults: 2, children: 2 }, r)).toBe(4); // 3,4 → 4
    expect(defaultPlanServings({ adults: 1, children: 0 }, r)).toBe(1);
  });

  it('reprend les portions de la recette quand le foyer n’est pas indiqué', () => {
    expect(defaultPlanServings(null, recipe({ servings: 4 }))).toBe(4);
  });
});

describe('repas affichés et anciens repas', () => {
  const plan = [
    meal({ id: 'hier', day: '2026-11-29' }),
    meal({ id: 'b', day: '2026-12-02', addedAt: '2026-11-29T09:00:00.000Z' }),
    meal({ id: 'a', day: '2026-12-02', addedAt: '2026-11-29T08:00:00.000Z' }),
    meal({ id: 'auj', day: TODAY }),
    meal({ id: 'loin', day: '2026-12-07' }),
    meal({ id: 'vieux', day: '2026-11-20' }),
  ];

  it('garde aujourd’hui et les 6 jours suivants, dans l’ordre', () => {
    expect(upcomingMeals(plan, TODAY).map((m) => m.id)).toEqual(['auj', 'a', 'b']);
  });

  it('n’efface que les repas passés depuis plus d’une semaine', () => {
    expect(stalePlanEntries(plan, TODAY).map((m) => m.id)).toEqual(['vieux']);
  });

  it(`limite à ${MAX_MEALS_PER_DAY} repas par jour`, () => {
    const full = [meal({ id: '1' }), meal({ id: '2' }), meal({ id: '3' })];
    expect(canPlanOn(full, TODAY)).toBe(false);
    expect(canPlanOn(full, '2026-12-01')).toBe(true);
  });
});

describe('quantités additionnées', () => {
  it('additionne les mêmes unités et garde les autres côte à côte', () => {
    expect(mergeQuantities('200 g', '150 g')).toBe('350 g');
    expect(mergeQuantities('2', '1,5')).toBe('3,5');
    expect(mergeQuantities('200 g', '1 kg')).toBe('200 g + 1 kg');
    expect(mergeQuantities('½ c. à s.', '1 c. à s.')).toBe('½ c. à s. + 1 c. à s.');
    expect(mergeQuantities('', '3')).toBe('3');
  });
});

describe('courses de la semaine', () => {
  const pates = recipe({
    id: 'pates',
    servings: 2,
    ingredients: [
      { name: 'pâtes', qty: 200, unit: 'g' },
      { name: 'parmesan', qty: 40, unit: 'g' },
      { name: 'basilic', optional: true },
    ],
  });
  const gratin = recipe({
    id: 'gratin',
    servings: 4,
    ingredients: [
      { name: 'pâtes', qty: 400, unit: 'g' },
      { name: 'crème', qty: 20, unit: 'cl' },
    ],
  });
  const recipes = new Map([pates, gratin].map((r) => [r.id, r]));

  it('réunit un même ingrédient demandé par deux recettes, aux bonnes portions', () => {
    const result = planShopping(
      [meal({ id: '1', recipeId: 'pates', servings: 2 }), meal({ id: '2', recipeId: 'gratin', servings: 2 })],
      recipes,
      [],
      [],
      NOW,
    );
    expect(result.mealCount).toBe(2);
    expect(result.missing).toEqual([
      { name: 'Pâtes', quantity: '400 g' }, // 200 g + 200 g (gratin pour 2 au lieu de 4)
      { name: 'Parmesan', quantity: '40 g' },
      { name: 'Crème', quantity: '10 cl' },
    ]);
  });

  it('laisse de côté ce qui est au frigo, sur la liste ou facultatif', () => {
    const result = planShopping(
      [meal({ recipeId: 'pates' })],
      recipes,
      [product({ name: 'Parmesan râpé' })],
      [
        {
          id: 'i',
          name: 'pâtes',
          category: 'autre',
          quantity: '',
          checked: false,
          source: 'manual',
          addedAt: '2026-11-29T08:00:00.000Z',
        },
      ],
      NOW,
    );
    expect(result.missing).toEqual([]);
  });

  it('ignore une recette inconnue', () => {
    expect(planShopping([meal({ recipeId: 'disparue' })], recipes, [], [], NOW)).toEqual({ missing: [], mealCount: 0 });
  });
});

describe('sauvegarde du planning', () => {
  const realId = RECIPES[0]!.id;

  it('valide chaque repas et borne les portions', () => {
    const ids = new Set([realId]);
    expect(
      parseMealPlanEntry({ id: 'x', recipeId: realId, day: '2026-12-01', servings: 40, addedAt: NOW.toISOString() }, ids),
    ).toEqual({ id: 'x', recipeId: realId, day: '2026-12-01', servings: 12, addedAt: NOW.toISOString() });
    expect(parseMealPlanEntry({ id: 'x', recipeId: 'inconnue', day: '2026-12-01', addedAt: NOW.toISOString() }, ids)).toBeNull();
    expect(parseMealPlanEntry({ id: 'x', recipeId: realId, day: '2026-02-30', addedAt: NOW.toISOString() }, ids)).toBeNull();
  });

  it('fait l’aller-retour dans une sauvegarde et lit les anciennes sans planning', () => {
    const plan = [meal({ id: 'a', recipeId: realId, day: '2026-12-01', servings: 3 })];
    const parsed = parseBackup(JSON.stringify(buildBackup([], DEFAULT_SETTINGS, NOW, { mealPlan: plan })));
    expect(parsed.mealPlan).toEqual(plan);

    const old = { ...buildBackup([], DEFAULT_SETTINGS, NOW), version: 4 } as Record<string, unknown>;
    delete old.mealPlan;
    expect(parseBackup(JSON.stringify(old)).mealPlan).toEqual([]);
  });
});
