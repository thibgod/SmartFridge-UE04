export interface WasteStats {
  consumedCount: number;
  discardedCount: number;
  closedCount: number;
  /** Part des produits jetés parmi les produits clôturés (0 à 1), null sans historique. */
  wasteRate: number | null;
  /** Montants en centimes pour éviter les erreurs d’arrondi. Valeur mangée (pas une économie en soi). */
  eatenCents: number;
  lostCents: number;
  /** Valeur des produits clôturés au prix connu (mangé + jeté). */
  trackedCents: number;
  /** Part jetée en valeur (0 à 1), null sans produit au prix connu. */
  wasteShare: number | null;
  /**
   * Économie estimée : somme de prix × (taux de référence − part jetée) sur les produits clôturés (voir utils/reference.ts).
   * Négative si l’on jette plus que la référence.
   */
  avoidedCents: number;
  /** Part de référence en valeur (moyenne des taux pondérée par les prix), null sans produit au prix connu. */
  referenceShare: number | null;
  /** Vrai si la référence a déjà suivi les progrès de l’utilisateur (elle n’est plus celle d’un foyer moyen). */
  referenceAdapted: boolean;
  /** Produits consommés de justesse (au plus « seuil urgent » jours avant la date, ou après). */
  rescuedCount: number;
  rescuedCents: number;
  /** Produits clôturés sans prix renseigné (exclus des montants). */
  unpricedCount: number;
}

export interface AverageComparison {
  /** Part jetée par l’utilisateur, en valeur (0 à 1). */
  share: number;
  /** Part de référence (0 à 1) : celle d’un foyer moyen, puis ajustée selon les progrès de l’utilisateur. */
  averageShare: number;
  avoidedCents: number;
  /** Vrai si la référence n’est plus celle d’un foyer moyen. */
  adapted: boolean;
  verdict: 'better' | 'similar' | 'worse';
}
