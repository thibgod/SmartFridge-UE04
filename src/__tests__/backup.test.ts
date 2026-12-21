import { buildCustomRecipe, EMPTY_DRAFT } from '@/features/recipes/customRecipes';
import { sanitizeSettings } from '@/repositories/settingsRepository';
import { BackupError, buildBackup, parseBackup } from '@/services/backup/format';
import type { Product } from '@/types/product';
import { DEFAULT_SETTINGS } from '@/types/settings';

const product = (overrides: Partial<Product> = {}): Product => ({
  id: 'p1',
  name: 'Yaourt',
  category: 'produits_laitiers',
  quantity: '4',
  expiresAt: '2026-10-20',
  location: 'frigo',
  price: 1.6,
  source: 'manual',
  status: 'active',
  addedAt: '2026-10-01T08:00:00.000Z',
  updatedAt: '2026-10-01T08:00:00.000Z',
  ...overrides,
});

describe('sauvegarde', () => {
  it('fait un aller-retour sans perte', () => {
    const items = [product(), product({ id: 'p2', status: 'discarded', closedAt: '2026-10-05T10:00:00.000Z' })];
    const file = buildBackup(items, { ...DEFAULT_SETTINGS, reminderHour: 18, onboardingDone: true, swipeHintSeen: true });
    const parsed = parseBackup(JSON.stringify(file));
    expect(parsed.products).toEqual(items);
    expect(parsed.settings).toMatchObject({ reminderHour: 18 });
    expect(parsed.settings).not.toHaveProperty('onboardingDone');
    expect(parsed.settings).not.toHaveProperty('swipeHintSeen');
    expect(parsed.settings).not.toHaveProperty('premiumCached');
    expect(parsed.settings).not.toHaveProperty('receiptUsage');
    expect(parsed.skipped).toBe(0);
  });

  it('ignore les entrées invalides ou en double et corrige les valeurs inconnues', () => {
    const parsed = parseBackup(
      JSON.stringify({
        format: 'smartfridge-backup',
        version: 1,
        products: [
          product({ category: 'inconnue' as never, location: 'cave' as never, price: -3 }),
          product(), // doublon d’identifiant
          { id: 'x', name: '', expiresAt: '2026-10-20', addedAt: '2026-10-01T08:00:00Z' },
          { id: 'y', name: 'Date fausse', expiresAt: '2026-02-30', addedAt: '2026-10-01T08:00:00Z' },
          'pas un objet',
        ],
      }),
    );
    expect(parsed.products).toHaveLength(1);
    expect(parsed.products[0]).toMatchObject({ category: 'autre', location: 'frigo', price: undefined });
    expect(parsed.skipped).toBe(4);
  });

  it('refuse les fichiers étrangers ou trop récents', () => {
    expect(() => parseBackup('pas du json')).toThrow(BackupError);
    expect(() => parseBackup(JSON.stringify({ format: 'autre-app', version: 1, products: [] }))).toThrow(BackupError);
    expect(() => parseBackup(JSON.stringify({ format: 'smartfridge-backup', version: 99, products: [] }))).toThrow(
      /plus récente/,
    );
  });
});

describe('réglages', () => {
  it('retombe sur les valeurs par défaut si une valeur est hors limites', () => {
    expect(
      sanitizeSettings({ reminderHour: 42, reminderDaysBefore: 9, urgentThresholdDays: 3, remindersEnabled: 'oui' }),
    ).toEqual({ ...DEFAULT_SETTINGS, urgentThresholdDays: 3 });
  });
});

describe('sauvegarde v6 : recettes perso et avis', () => {
  const custom = buildCustomRecipe(
    {
      ...EMPTY_DRAFT,
      title: 'Tarte du dimanche',
      ingredientsText: '200 g de farine\n3 œufs',
      stepsText: 'Mélangez.\nCuire 30 minutes.',
    },
    'perso-abc',
  );

  it('garde les recettes perso, leurs repas prévus et les avis', () => {
    const backup = buildBackup([], DEFAULT_SETTINGS, new Date('2026-12-11T10:00:00Z'), {
      customRecipes: [custom],
      recipeNotes: [{ recipeId: 'gratin', rating: 4, memo: 'Plus de fromage', updatedAt: '2026-12-10T10:00:00Z' }],
      mealPlan: [{ id: 'm1', recipeId: 'perso-abc', day: '2026-12-12', servings: 2, addedAt: '2026-12-11T10:00:00Z' }],
    });
    expect(backup.version).toBe(6);
    const parsed = parseBackup(JSON.stringify(backup));
    expect(parsed.customRecipes).toEqual([custom]);
    expect(parsed.recipeNotes).toEqual([
      { recipeId: 'gratin', rating: 4, memo: 'Plus de fromage', updatedAt: '2026-12-10T10:00:00Z' },
    ]);
    expect(parsed.mealPlan.map((meal) => meal.recipeId)).toEqual(['perso-abc']);
  });

  it('écarte une recette perso ou un avis illisible', () => {
    const backup = {
      ...buildBackup([], DEFAULT_SETTINGS),
      customRecipes: [
        { id: 'gratin', title: 'Imposteur', ingredients: [{ name: 'x' }], steps: ['y'] },
        { id: 'perso-1', title: 'Vide' },
      ],
      recipeNotes: [
        { recipeId: 'gratin', rating: 9 },
        { recipeId: '', memo: 'x' },
      ],
    };
    const parsed = parseBackup(JSON.stringify(backup));
    expect(parsed.customRecipes).toEqual([]);
    expect(parsed.recipeNotes).toEqual([]);
  });

  it('lit encore une sauvegarde v5 sans recettes perso', () => {
    const { customRecipes: _a, recipeNotes: _b, ...v5 } = { ...buildBackup([], DEFAULT_SETTINGS), version: 5 };
    const parsed = parseBackup(JSON.stringify(v5));
    expect(parsed.customRecipes).toEqual([]);
    expect(parsed.recipeNotes).toEqual([]);
  });
});
