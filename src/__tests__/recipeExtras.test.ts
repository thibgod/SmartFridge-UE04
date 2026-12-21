import { RECIPES } from '@/data/recipes';
import { SUBSTITUTIONS } from '@/data/substitutions';
import { isRecipeLocked } from '@/features/premium/limits';
import {
  buildCustomRecipe,
  CUSTOM_RECIPE_PREFIX,
  draftFromRecipe,
  EMPTY_DRAFT,
  ingredientToLine,
  parseCustomRecipe,
  parseIngredientLine,
  parseRecipeNote,
  validateDraft,
} from '@/features/recipes/customRecipes';
import { addCookTimer, cookTimerMessage, formatClock, MAX_COOK_TIMERS, remainingSeconds } from '@/features/recipes/cookTimers';
import { isAlmostReady, matchesRecipeFilter } from '@/features/recipes/recipeFilters';
import { ingredientsForStep, substitutesFor } from '@/features/recipes/recipeIngredients';
import type { RecipeMatch } from '@/features/recipes/recipeMatching';
import { formatRecipeForSharing } from '@/features/recipes/recipeShare';
import type { Recipe } from '@/types/content';
import type { Product } from '@/types/product';

const recipe = (overrides: Partial<Recipe> = {}): Recipe => ({ ...RECIPES[0]!, ...overrides });

const match = (r: Recipe, have: number, total: number): RecipeMatch => ({
  recipe: r,
  score: 0,
  urgentProducts: [],
  otherProducts: [],
  coverage: { have, total, missing: r.ingredients.slice(0, total - have) },
});

describe('filtres des recettes', () => {
  it('repère les recettes auxquelles il ne manque qu’un ingrédient', () => {
    expect(isAlmostReady(match(recipe(), 3, 4))).toBe(true);
    expect(isAlmostReady(match(recipe(), 4, 4))).toBe(false);
    expect(isAlmostReady(match(recipe(), 2, 4))).toBe(false);
    // Une recette à un seul ingrédient manquant n’est pas « presque prête ».
    expect(isAlmostReady(match(recipe(), 0, 1))).toBe(false);
  });

  it('filtre par étiquette, durée, favoris et recettes perso', () => {
    const quick = recipe({ id: 'a', durationMinutes: 15, tags: ['sans-four', 'enfants'] });
    const slow = recipe({ id: 'b', durationMinutes: 45, tags: ['batch'], custom: true });
    const none = new Set<string>();
    expect(matchesRecipeFilter(match(quick, 1, 2), 'quick', none)).toBe(true);
    expect(matchesRecipeFilter(match(slow, 1, 2), 'quick', none)).toBe(false);
    expect(matchesRecipeFilter(match(quick, 1, 2), 'sans-four', none)).toBe(true);
    expect(matchesRecipeFilter(match(slow, 1, 2), 'batch', none)).toBe(true);
    expect(matchesRecipeFilter(match(quick, 1, 2), 'enfants', none)).toBe(true);
    expect(matchesRecipeFilter(match(slow, 1, 2), 'mine', none)).toBe(true);
    expect(matchesRecipeFilter(match(quick, 1, 2), 'mine', none)).toBe(false);
    expect(matchesRecipeFilter(match(quick, 1, 2), 'favorites', new Set(['a']))).toBe(true);
  });
});

describe('partage d’une recette', () => {
  it('met les quantités à l’échelle et numérote les étapes', () => {
    const r = recipe({
      title: 'Omelette',
      servings: 2,
      ingredients: [
        { name: 'œufs', one: 'œuf', qty: 4 },
        { name: 'fromage râpé', qty: 50, unit: 'g', optional: true },
      ],
      steps: ['Battre les œufs.', 'Cuire 5 minutes.'],
      tip: 'Ajoutez vos restes.',
    });
    const text = formatRecipeForSharing(r, 1);
    expect(text).toContain('🍽️ Omelette');
    expect(text).toContain('1 personne');
    expect(text).toContain('• 2 œufs');
    expect(text).toContain('• 25 g de fromage râpé (facultatif)');
    expect(text).toContain('1. Battre les œufs.\n2. Cuire 5 minutes.');
    expect(text).toContain('💡 Ajoutez vos restes.');
    expect(text.endsWith('Partagé depuis SmartFridge, l’app anti-gaspi.')).toBe(true);
  });
});

describe('mode cuisine', () => {
  const gratin = RECIPES.find((r) => r.id === 'gratin')!;

  it('relie une étape aux ingrédients qu’elle cite', () => {
    const names = (step: string) => ingredientsForStep(gratin, step).map((i) => i.name);
    expect(names('Parsemez de fromage et enfournez 25 minutes.')).toEqual(['fromage râpé']);
    expect(names('Battez l’œuf avec la crème ou le lait, salez, poivrez.')).toEqual(
      expect.arrayContaining(['œuf', 'crème ou lait']),
    );
    expect(names('Préchauffez le four à 200 °C.')).toEqual([]);
  });

  it('chaque recette intégrée relie au moins une étape à un ingrédient', () => {
    for (const r of RECIPES) {
      const linked = r.steps.some((step) => ingredientsForStep(r, step).length > 0);
      expect({ id: r.id, linked }).toEqual({ id: r.id, linked: true });
    }
  });

  it('gère plusieurs minuteurs, un par étape, trois au plus', () => {
    let timers = addCookTimer([], 0, 10, 0);
    timers = addCookTimer(timers, 2, 5, 1000);
    expect(timers.map((t) => t.step)).toEqual([2, 0]);
    // Relancer l’étape 0 remplace son minuteur.
    timers = addCookTimer(timers, 0, 1, 2000);
    expect(timers).toHaveLength(2);
    expect(timers.find((t) => t.step === 0)?.endsAt).toBe(62_000);
    timers = addCookTimer(timers, 3, 30, 3000);
    timers = addCookTimer(timers, 4, 2, 4000);
    expect(timers).toHaveLength(MAX_COOK_TIMERS);
    expect(timers.map((t) => t.step)).toContain(4);
    expect(timers.map((t) => t.step)).not.toContain(3);
  });

  it('affiche le temps restant', () => {
    const [timer] = addCookTimer([], 1, 90, 0);
    expect(formatClock(remainingSeconds(timer!, 0))).toBe('1:30:00');
    expect(formatClock(remainingSeconds(timer!, 90 * 60_000 - 65_000))).toBe('1:05');
    expect(remainingSeconds(timer!, 99 * 60_000)).toBe(0);
    expect(cookTimerMessage('Gratin', 1).body).toBe('Gratin : le minuteur de l’étape 2 est terminé.');
  });
});

describe('mes recettes', () => {
  it('lit les lignes d’ingrédients', () => {
    expect(parseIngredientLine('200 g de farine')).toEqual({ name: 'farine', qty: 200, unit: 'g' });
    expect(parseIngredientLine('20 cl d’huile d’olive')).toEqual({ name: 'huile d’olive', qty: 20, unit: 'cl' });
    expect(parseIngredientLine('3 œufs')).toEqual({ name: 'œufs', qty: 3 });
    expect(parseIngredientLine('½ oignon')).toEqual({ name: 'oignon', qty: 0.5 });
    expect(parseIngredientLine('1,5 l de lait')).toEqual({ name: 'lait', qty: 1.5, unit: 'l' });
    expect(parseIngredientLine('2 cas de sucre')).toEqual({ name: 'sucre', qty: 2, unit: 'c. à s.' });
    expect(parseIngredientLine('fromage râpé (facultatif)')).toEqual({ name: 'fromage râpé', optional: true });
    expect(parseIngredientLine('sel')).toEqual({ name: 'sel' });
  });

  it('retrouve le texte saisi pour modifier une recette', () => {
    for (const line of ['200 g de farine', '3 œufs', '20 cl d’huile', 'fromage râpé (facultatif)']) {
      expect(ingredientToLine(parseIngredientLine(line))).toBe(line);
    }
  });

  it('construit une recette perso utilisable par le classement', () => {
    const draft = {
      ...EMPTY_DRAFT,
      title: '  Gratin de courgettes  ',
      ingredientsText: '- 2 courgettes\n\n• 100 g de fromage râpé\n20 cl de crème',
      stepsText: '1. Coupez les courgettes.\n2) Enfournez 30 minutes.',
      tags: ['vegetarien' as const],
    };
    expect(validateDraft(draft)).toEqual({});
    const r = buildCustomRecipe(draft, 'perso-1');
    expect(r.title).toBe('Gratin de courgettes');
    expect(r.custom).toBe(true);
    expect(r.ingredients).toHaveLength(3);
    expect(r.steps).toEqual(['Coupez les courgettes.', 'Enfournez 30 minutes.']);
    expect(r.categories).toContain('fruits_legumes');
    expect(isRecipeLocked(r.id, false)).toBe(false);
    expect(r.id.startsWith(CUSTOM_RECIPE_PREFIX)).toBe(true);
    // Relue depuis la base : identique.
    expect(parseCustomRecipe(JSON.parse(JSON.stringify(r)))).toEqual(r);
    expect(draftFromRecipe(r).ingredientsText).toBe('2 courgettes\n100 g de fromage râpé\n20 cl de crème');
  });

  it('refuse un formulaire incomplet', () => {
    expect(Object.keys(validateDraft(EMPTY_DRAFT)).sort()).toEqual(['ingredientsText', 'stepsText', 'title']);
  });

  it('lit un avis : note de 1 à 5 et mémo', () => {
    expect(parseRecipeNote({ recipeId: 'gratin', rating: 4.4, memo: ' ok ', updatedAt: '2026-12-01T00:00:00Z' })).toEqual({
      recipeId: 'gratin',
      rating: 4,
      memo: 'ok',
      updatedAt: '2026-12-01T00:00:00Z',
    });
    expect(parseRecipeNote({ recipeId: 'gratin', rating: 0 })).toBeNull();
  });
});

describe('remplacements', () => {
  const product = (name: string) =>
    ({ id: name, name, category: 'produits_laitiers', status: 'active', expiresAt: '2099-01-01' }) as Product;

  it('propose d’abord ce qu’on a dans le frigo', () => {
    const subs = substitutesFor({ name: 'crème', match: ['creme'] }, [product('Yaourt nature')]);
    expect(subs[0]).toMatchObject({ name: 'yaourt nature', product: { name: 'Yaourt nature' } });
    expect(subs.length).toBeGreaterThan(1);
  });

  it('ne propose rien pour un ingrédient inconnu', () => {
    expect(substitutesFor({ name: 'safran' }, [])).toEqual([]);
  });

  it('chaque remplacement a au moins une option', () => {
    for (const sub of SUBSTITUTIONS) expect(sub.options.length).toBeGreaterThan(0);
  });
});
