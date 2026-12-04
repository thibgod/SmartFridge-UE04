/** Minuscules, sans accents ni espaces superflus : « Crème Fraîche » → « creme fraiche ». */
export function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/œ/gi, 'oe')
    .replace(/æ/gi, 'ae')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function pluralize(count: number, singular: string, plural = `${singular}s`): string {
  return `${count} ${count > 1 ? plural : singular}`;
}

/**
 * Quantité affichée avec le vrai signe de multiplication : « 4 x 100 g » ou « 2X75g » devient
 * « 4 × 100 g » et « 2 × 75g » (saisie au clavier, ticket de caisse). Le reste du texte ne change pas.
 */
export function displayQuantity(quantity: string): string {
  return quantity.replace(/(\d)\s*[xX*×]\s*(\d)/g, '$1 × $2');
}
