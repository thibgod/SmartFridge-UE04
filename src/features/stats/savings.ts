import type { AverageComparison, WasteStats } from '@/types/stats';
import { formatCents } from '@/utils/price';
import { REFERENCE_SETTINGS } from '@/utils/reference';
import { hasEnoughSavingsData } from '@/utils/stats';
import { pluralize } from '@/utils/text';

/** Affiché à la place du montant « Économisés » tant qu’il y a trop peu d’achats suivis. */
export const NOT_ENOUGH_DATA = 'Pas encore assez de données';
export const NOT_ENOUGH_DATA_HINT = `dès ${formatCents(REFERENCE_SETTINGS.minQuarterCents)} d’achats suivis`;

export interface SavingsText {
  /** Phrase principale : la part jetée comparée au foyer moyen. */
  headline: string;
  /** Produits sauvés de justesse, null s’il n’y en a pas. */
  rescued: string | null;
  /** Explication de l’équilibre quand la référence a suivi les progrès, sinon null. */
  balance: string | null;
}

/** « dans un foyer moyen » tant que la référence n’a pas bougé, ensuite « pour votre référence ». */
export const referenceLabel = (adapted: boolean) => (adapted ? 'pour votre référence' : 'dans un foyer moyen');

// Espaces insécables : « 15 % » et « moyen : » ne se coupent jamais en fin de ligne.
const NBSP = '\u00a0';
const percent = (share: number) => `${Math.round(share * 100)}${NBSP}%`;

/** Textes de la carte « Par rapport à un foyer moyen » (vouvoiement, typographie française). */
export function savingsText(comparison: AverageComparison, stats: WasteStats, urgentThreshold: number): SavingsText {
  const you = percent(comparison.share);
  const average = percent(comparison.averageShare);
  const where = referenceLabel(comparison.adapted);
  // Sous le seuil, aucun montant : il ne voudrait encore rien dire.
  const amount = hasEnoughSavingsData(stats)
    ? `${NBSP}: environ ${formatCents(comparison.avoidedCents)} de moins à la poubelle.`
    : '.';
  const headline =
    comparison.verdict === 'better'
      ? `Vous jetez ${you} de vos courses, contre environ ${average} ${where}${amount}`
      : comparison.verdict === 'similar'
        ? `Vous jetez ${you} de vos courses, à peu près autant que ${comparison.adapted ? 'votre référence' : 'un foyer moyen'} (environ ${average}).`
        : `Vous jetez ${you} de vos courses, contre environ ${average} ${where}. Commencez par les produits en haut de « Mon frigo » : ce sont les plus pressés.`;
  const balance = comparison.adapted
    ? `Votre référence s’est ajustée à vos progrès${NBSP}: vos économies se stabilisent, mais vos pertes restent basses elles aussi. C’est l’équilibre d’un foyer qui gaspille peu.`
    : null;
  const days = pluralize(urgentThreshold, 'jour');
  const rescued =
    stats.rescuedCount > 0
      ? // Pas « Dont » : ce montant n’est pas une partie des économies (il peut même les dépasser).
        `${formatCents(stats.rescuedCents)} de produits sauvés de justesse${NBSP}: ${pluralize(stats.rescuedCount, 'produit mangé', 'produits mangés')} à ${days} ou moins de leur date.`
      : null;
  return { headline, rescued, balance };
}

/** Rappel des produits périmés oubliés (voir forgottenProducts), null s’il n’y en a pas. */
export function forgottenNotice(count: number): string | null {
  if (count <= 0) return null;
  const many = count > 1;
  return `${count} produit${many ? 's' : ''} périmé${many ? 's' : ''} depuis plus d’une semaine ${many ? 'sont' : 'est'} encore dans « Mon frigo »${NBSP}: marquez-${many ? 'les' : 'le'} « Consommé » ou « Jeté » pour que vos montants soient justes.`;
}
