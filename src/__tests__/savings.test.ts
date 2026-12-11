import { NOT_ENOUGH_DATA, forgottenNotice, savingsText } from '@/features/stats/savings';
import { buildReportHtml } from '@/features/stats/reportHtml';
import type { Product } from '@/types/product';
import { REFERENCE_SETTINGS } from '@/utils/reference';
import {
  AVERAGE_WASTE_SHARE,
  compareToAverage,
  computeWasteStats,
  forgottenProducts,
  hasEnoughSavingsData,
  isRescued,
} from '@/utils/stats';

const product = (overrides: Partial<Product>): Product => ({
  id: Math.random().toString(36),
  name: 'Produit',
  category: 'autre',
  quantity: '1',
  expiresAt: '2026-10-20',
  location: 'frigo',
  source: 'manual',
  status: 'consumed',
  addedAt: '2026-10-01T08:00:00.000Z',
  updatedAt: '2026-10-01T08:00:00.000Z',
  ...overrides,
});
const on = (day: string) => new Date(`${day}T12:00:00`).toISOString();
// Texte normalisé : espaces insécables de Intl remplacées par des espaces simples.
const plain = (text: string) => text.replace(/[  ]/g, ' ');

describe('sauvé de justesse', () => {
  it('compte les produits mangés près de leur date ou après', () => {
    expect(isRescued(product({ closedAt: on('2026-10-17') }), 3)).toBe(true);
    expect(isRescued(product({ closedAt: on('2026-10-22') }), 3)).toBe(true);
    expect(isRescued(product({ closedAt: on('2026-10-16') }), 3)).toBe(false);
    // Le seuil suit le réglage « urgent » de l’utilisateur.
    expect(isRescued(product({ closedAt: on('2026-10-16') }), 5)).toBe(true);
  });

  it('ignore les produits jetés ou encore au frigo', () => {
    expect(isRescued(product({ status: 'discarded', closedAt: on('2026-10-19') }))).toBe(false);
    expect(isRescued(product({ status: 'active' }))).toBe(false);
  });
});

describe('économies par rapport à un foyer moyen', () => {
  it('part d’un foyer moyen (15 %) pour chaque catégorie', () => {
    expect(AVERAGE_WASTE_SHARE).toBe(0.15);
    expect(Object.values(REFERENCE_SETTINGS.universal).every((r) => r === AVERAGE_WASTE_SHARE)).toBe(true);
  });

  it('jeter plus que la référence donne une économie négative (une perte)', () => {
    const stats = computeWasteStats([product({ price: 75 }), product({ status: 'discarded', price: 25 })]);
    expect(stats.avoidedCents).toBe(-1_000);
  });

  it('calcule la part jetée en valeur et les produits sauvés', () => {
    const stats = computeWasteStats([
      product({ price: 60, closedAt: on('2026-10-02') }),
      product({ price: 34, closedAt: on('2026-10-19') }),
      product({ status: 'discarded', price: 6, closedAt: on('2026-10-21') }),
      product({ status: 'consumed', closedAt: on('2026-10-19') }),
    ]);
    expect(stats).toMatchObject({
      eatenCents: 9_400,
      lostCents: 600,
      trackedCents: 10_000,
      wasteShare: 0.06,
      avoidedCents: 900,
      rescuedCount: 2,
      rescuedCents: 3_400,
      unpricedCount: 1,
    });
    expect(compareToAverage(stats)).toEqual({
      share: 0.06,
      averageShare: 0.15,
      avoidedCents: 900,
      adapted: false,
      verdict: 'better',
    });
  });

  it('se dit « dans la moyenne » à moins de 2 points d’écart', () => {
    const stats = computeWasteStats([product({ price: 86 }), product({ status: 'discarded', price: 14 })]);
    expect(compareToAverage(stats)?.verdict).toBe('similar');
    const worse = computeWasteStats([product({ price: 70 }), product({ status: 'discarded', price: 30 })]);
    expect(compareToAverage(worse)).toMatchObject({ verdict: 'worse', avoidedCents: -1_500 });
  });

  it('ne compare rien sans produit au prix connu', () => {
    expect(compareToAverage(computeWasteStats([product({})]))).toBeNull();
    expect(computeWasteStats([]).wasteShare).toBeNull();
  });

  it('rédige les phrases en vouvoyant', () => {
    const stats = computeWasteStats([
      product({ price: 60, closedAt: on('2026-10-02') }),
      product({ price: 34, closedAt: on('2026-10-19') }),
      product({ status: 'discarded', price: 6 }),
    ]);
    const comparison = compareToAverage(stats);
    if (!comparison) throw new Error('comparaison attendue');
    const text = savingsText(comparison, stats, 3);
    expect(plain(text.headline)).toBe(
      'Vous jetez 6 % de vos courses, contre environ 15 % dans un foyer moyen : environ 9,00 € de moins à la poubelle.',
    );
    expect(plain(text.rescued ?? '')).toBe(
      '34,00 € de produits sauvés de justesse : 1 produit mangé à 3 jours ou moins de leur date.',
    );
    // 34 € sauvés de justesse pour 9 € d’économies : la phrase ne doit pas les présenter comme une partie (« Dont »).
    expect(stats.rescuedCents).toBeGreaterThan(stats.avoidedCents);
    expect(text.rescued).not.toMatch(/^Dont/);
  });

  it('parle de « votre référence » et explique l’équilibre quand elle a suivi les progrès', () => {
    const stats = computeWasteStats([product({ price: 96 }), product({ status: 'discarded', price: 4 })]);
    const text = savingsText({ share: 0.04, averageShare: 0.125, avoidedCents: 850, adapted: true, verdict: 'better' }, stats, 3);
    expect(plain(text.headline)).toBe(
      'Vous jetez 4 % de vos courses, contre environ 13 % pour votre référence : environ 8,50 € de moins à la poubelle.',
    );
    expect(text.balance).toContain('vos pertes restent basses');
    expect(
      savingsText({ share: 0.06, averageShare: 0.15, avoidedCents: 900, adapted: false, verdict: 'better' }, stats, 3).balance,
    ).toBeNull();
  });

  it('affiche la même économie dans le rapport PDF', () => {
    const html = plain(
      buildReportHtml([product({ price: 94 }), product({ status: 'discarded', price: 6 })], new Date(2026, 9, 25)),
    );
    expect(html).toContain('≈ 9,00 €');
    expect(html).toContain('6&nbsp;% jetés (moyenne ≈&nbsp;15&nbsp;%)');
  });
});

describe('« Économisés » : pas de montant sous 50 € d’achats suivis', () => {
  const report = (products: Product[]) => plain(buildReportHtml(products, new Date(2026, 9, 25)));

  it('sous le seuil : pas de montant, ni dans la phrase ni dans le PDF (la perte reste dans « Perdus »)', () => {
    // Un lait à 3 € jeté au milieu de 46 € de courses : 49 € suivis.
    const products = [product({ price: 46 }), product({ status: 'discarded', price: 3 })];
    const stats = computeWasteStats(products);
    expect(stats.trackedCents).toBe(4_900);
    expect(hasEnoughSavingsData(stats)).toBe(false);
    expect(stats.avoidedCents).toBe(435); // le calcul, lui, ne change pas
    const comparison = compareToAverage(stats);
    if (!comparison) throw new Error('comparaison attendue');
    expect(plain(savingsText(comparison, stats, 3).headline)).toBe(
      'Vous jetez 6 % de vos courses, contre environ 15 % dans un foyer moyen.',
    );
    const html = report(products);
    expect(html).toContain(`<div class="value">${NOT_ENOUGH_DATA}</div>`);
    expect(html).not.toContain('≈ 4,35 €');
  });

  it('au seuil (50 €) : le montant s’affiche', () => {
    const stats = computeWasteStats([product({ price: 47 }), product({ status: 'discarded', price: 3 })]);
    expect(stats.trackedCents).toBe(REFERENCE_SETTINGS.minQuarterCents);
    expect(hasEnoughSavingsData(stats)).toBe(true);
    expect(report([product({ price: 47 }), product({ status: 'discarded', price: 3 })])).toContain(
      '<div class="value green">≈ 4,50 €</div>',
    );
  });

  it('au-dessus du seuil, un montant négatif s’affiche en rouge', () => {
    const products = [product({ price: 60 }), product({ status: 'discarded', price: 40 })];
    expect(hasEnoughSavingsData(computeWasteStats(products))).toBe(true);
    expect(report(products)).toContain('<div class="value red">≈ -25,00 €</div>');
  });
});

describe('produits périmés oubliés', () => {
  const today = '2026-10-20';

  it('repère les produits encore au frigo et périmés depuis plus d’une semaine', () => {
    const forgotten = forgottenProducts(
      [
        product({ id: 'oublie', status: 'active', expiresAt: '2026-10-12' }),
        product({ id: 'recent', status: 'active', expiresAt: '2026-10-13' }),
        product({ id: 'futur', status: 'active', expiresAt: '2026-10-25' }),
        product({ id: 'jete', status: 'discarded', expiresAt: '2026-09-01' }),
        product({ id: 'date-invalide', status: 'active', expiresAt: 'n’importe quoi' }),
      ],
      today,
    );
    expect(forgotten.map((p) => p.id)).toEqual(['oublie']);
  });

  it('ne les compte pas dans les montants : le Bilan le signale à la place', () => {
    const stats = computeWasteStats([product({ price: 10 }), product({ price: 10, status: 'active', expiresAt: '2026-09-01' })]);
    expect(stats.lostCents).toBe(0);
    expect(forgottenNotice(0)).toBeNull();
    expect(plain(forgottenNotice(1) ?? '')).toBe(
      '1 produit périmé depuis plus d’une semaine est encore dans « Mon frigo » : marquez-le « Consommé » ou « Jeté » pour que vos montants soient justes.',
    );
    expect(plain(forgottenNotice(3) ?? '')).toBe(
      '3 produits périmés depuis plus d’une semaine sont encore dans « Mon frigo » : marquez-les « Consommé » ou « Jeté » pour que vos montants soient justes.',
    );
  });
});
