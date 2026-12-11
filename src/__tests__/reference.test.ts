import type { Product, ProductCategory } from '@/types/product';
import { REFERENCE_SETTINGS, nextLevel, productSavingsCents, referenceRates } from '@/utils/reference';
import { comparePeriods, computeWasteStats } from '@/utils/stats';

const product = (overrides: Partial<Product>): Product => ({
  id: Math.random().toString(36),
  name: 'Produit',
  category: 'autre',
  quantity: '1',
  expiresAt: '2026-10-20',
  location: 'frigo',
  source: 'manual',
  status: 'consumed',
  addedAt: '2026-01-01T08:00:00.000Z',
  updatedAt: '2026-01-01T08:00:00.000Z',
  closedAt: '2026-01-15T12:00:00.000Z',
  ...overrides,
});

// Tous les taux de départ à 0,24, comme dans l’exemple du cahier des charges.
const at24 = {
  ...REFERENCE_SETTINGS,
  universal: Object.fromEntries(Object.keys(REFERENCE_SETTINGS.universal).map((c) => [c, 0.24])) as Record<
    ProductCategory,
    number
  >,
};

/** Un trimestre de courses : `spent` € achetés dont `thrown` € jetés, clôturés le `day`. */
const quarter = (day: string, spent: number, thrown: number): Product[] => [
  product({ price: spent - thrown, closedAt: `${day}T12:00:00.000Z` }),
  product({ status: 'discarded', price: thrown, closedAt: `${day}T12:00:00.000Z` }),
];

describe('économie d’un aliment : prix × (r − part jetée)', () => {
  it('tomates 6 € avec r = 0,20 : mangées, jetées, un tiers jeté', () => {
    expect(productSavingsCents(product({ price: 6 }), 0.2)).toBe(120);
    expect(productSavingsCents(product({ price: 6, status: 'discarded' }), 0.2)).toBe(-480);
    // « il en restait ⅓ » au moment de jeter : 6 × (0,20 − 0,33) ≈ −0,80 €
    expect(productSavingsCents(product({ price: 6, status: 'discarded', remaining: 1 / 3 }), 0.2)).toBe(-80);
  });

  it('un produit sans prix ou encore au frigo ne compte pas', () => {
    expect(productSavingsCents(product({}), 0.2)).toBe(0);
    expect(productSavingsCents(product({ price: 6, status: 'active' }), 0.2)).toBe(0);
  });

  it('exemple du mois : r = 0,24, total +1,56 €', () => {
    const month = [
      product({ name: 'Tomates', category: 'fruits_legumes', price: 6 }),
      product({ name: 'Poulet', category: 'viande_poisson', price: 8 }),
      product({ name: 'Yaourts', category: 'produits_laitiers', price: 3, status: 'discarded', remaining: 1 / 3 }),
      product({ name: 'Salade', category: 'fruits_legumes', price: 2, status: 'discarded' }),
    ];
    const rateOf = referenceRates(month, at24);
    expect(month.map((p) => productSavingsCents(p, rateOf(p)))).toEqual([144, 192, -28, -152]);
    expect(month.reduce((sum, p) => sum + productSavingsCents(p, rateOf(p)), 0)).toBe(156);
    // r_obs = 3 ÷ 19 ≈ 0,16 < 0,24, mais c’est le premier trimestre : il sert de repère, la référence ne bouge pas.
    expect(nextLevel({ rate: 0.24, best: null, worst: null }, 3 / 19, at24)).toEqual({ rate: 0.24, best: 3 / 19, worst: 3 / 19 });
  });
});

describe('la référence suit les progrès, trimestre par trimestre', () => {
  const rateIn = (history: Product[], day: string) =>
    referenceRates(history, at24)(product({ closedAt: `${day}T12:00:00.000Z` }));

  it('utilisateur stable : la référence ne bouge pas, les économies restent les mêmes', () => {
    const history = [...quarter('2026-01-15', 100, 10), ...quarter('2026-04-15', 100, 10), ...quarter('2026-07-15', 100, 10)];
    expect(rateIn(history, '2026-04-15')).toBe(0.24);
    expect(rateIn(history, '2026-10-15')).toBe(0.24);
    const stats = computeWasteStats(history);
    // Avec le taux de départ réel (15 %) : 3 trimestres stables à 10 % de 100 € ⇒ (15 − 10) × 3 = 15 €.
    expect(stats.avoidedCents).toBe(1_500);
    expect(stats.referenceAdapted).toBe(false);
  });

  it('progrès d’un trimestre à l’autre : la référence baisse d’un quart du progrès', () => {
    const history = [...quarter('2026-01-15', 100, 16), ...quarter('2026-04-15', 100, 10)];
    // Le trimestre du progrès est payé au taux d’avant…
    expect(rateIn(history, '2026-04-15')).toBe(0.24);
    // … le suivant part d’une référence plus basse : 0,24 − 0,25 × (0,16 − 0,10) = 0,225.
    expect(rateIn(history, '2026-07-15')).toBeCloseTo(0.225, 10);
  });

  it('un progrès de moins de 2 points compte comme stable', () => {
    const history = [...quarter('2026-01-15', 100, 16), ...quarter('2026-04-15', 100, 15)];
    expect(rateIn(history, '2026-07-15')).toBe(0.24);
  });

  it('nouveau pire trimestre au-dessus de la référence : elle remonte lentement', () => {
    const history = [...quarter('2026-01-15', 100, 16), ...quarter('2026-04-15', 100, 30)];
    expect(rateIn(history, '2026-07-15')).toBeCloseTo(0.24 + 0.1 * (0.3 - 0.24), 10);
  });

  it('gros gaspilleur stable : la référence ne remonte pas, ses pertes ne sont pas « pardonnées »', () => {
    const history = [30, 30, 30, 30].flatMap((thrown, i) =>
      quarter(['2026-01-15', '2026-04-15', '2026-07-15', '2026-10-15'][i]!, 100, thrown),
    );
    expect(rateIn(history, '2027-01-15')).toBe(0.24);
  });

  it('foyer irrégulier (10 % puis 4 % en alternance) : une seule baisse, pas d’effet cliquet', () => {
    const days = ['2025-02-15', '2025-05-15', '2025-08-15', '2025-11-15', '2026-02-15', '2026-05-15'];
    const history = days.flatMap((day, i) => quarter(day, 100, i % 2 === 0 ? 10 : 4));
    // Une seule baisse, au premier record (0,24 − 0,25 × 0,06), puis plus rien : ni les mauvais ni les bons trimestres suivants ne la font bouger.
    for (const day of ['2025-08-15', '2026-02-15', '2026-08-15']) expect(rateIn(history, day)).toBeCloseTo(0.225, 10);
  });

  it('moins bien qu’avant mais encore sous la référence : elle ne bouge pas (les économies baissent d’elles-mêmes)', () => {
    const history = [...quarter('2026-01-15', 100, 10), ...quarter('2026-04-15', 100, 18)];
    expect(rateIn(history, '2026-07-15')).toBe(0.24);
  });

  it('plancher à 2 %, plafond à 100 %', () => {
    expect(nextLevel({ rate: 0.03, best: 0.2, worst: 0.2 }, 0, at24).rate).toBe(0.02);
    expect(nextLevel({ rate: 0.99, best: 0.2, worst: 0.2 }, 1, at24).rate).toBeCloseTo(0.991, 10);
    expect(nextLevel({ rate: 1, best: 0.2, worst: 0.2 }, 1, at24).rate).toBe(1);
  });

  it('un trimestre trop petit (moins de 50 €) ne fait pas bouger la référence', () => {
    const history = [...quarter('2026-01-15', 100, 16), ...quarter('2026-04-15', 20, 0)];
    expect(rateIn(history, '2026-07-15')).toBe(0.24);
  });

  it('chaque catégorie a sa propre référence', () => {
    const veg = (day: string, spent: number, thrown: number) =>
      quarter(day, spent, thrown).map((p) => ({ ...p, category: 'fruits_legumes' as const }));
    const history = [...veg('2026-01-15', 100, 16), ...veg('2026-04-15', 100, 4), ...quarter('2026-04-15', 100, 16)];
    const rateOf = referenceRates(history, at24);
    expect(rateOf(product({ category: 'fruits_legumes', closedAt: '2026-07-15T12:00:00.000Z' }))).toBeCloseTo(0.21, 10);
    expect(rateOf(product({ category: 'autre', closedAt: '2026-07-15T12:00:00.000Z' }))).toBe(0.24);
  });
});

describe('les économies passées ne changent plus', () => {
  it('ajouter des trimestres ne recalcule pas les anciens', () => {
    const early = [...quarter('2026-01-15', 100, 16), ...quarter('2026-04-15', 100, 10)];
    const before = computeWasteStats(early).avoidedCents;
    const later = [...early, ...quarter('2026-07-15', 100, 2), ...quarter('2026-10-15', 100, 2)];
    const sameProducts = computeWasteStats(early, undefined, later).avoidedCents;
    expect(sameProducts).toBe(before);
  });

  it('les statistiques d’une période gardent les taux calculés sur tout l’historique', () => {
    const history = [...quarter('2026-01-15', 100, 14), ...quarter('2026-04-15', 100, 4), ...quarter('2026-07-15', 100, 4)];
    const now = new Date('2026-07-31T12:00:00.000Z');
    const { current } = comparePeriods(history, '30d', now);
    // Juillet : référence 0,15 − 0,25 × (0,14 − 0,04) = 0,125 ⇒ 100 × 0,125 − 4 = 8,50 € (et non 15 − 4 = 11 €).
    expect(current.avoidedCents).toBe(850);
    expect(current.referenceAdapted).toBe(true);
    expect(current.referenceShare).toBeCloseTo(0.125, 10);
  });
});
