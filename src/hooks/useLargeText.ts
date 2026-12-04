import { useWindowDimensions } from 'react-native';

import { isLargeText } from '@/utils/layout';

/** Vrai quand le texte est réglé sur une taille d’accessibilité : empiler plutôt que juxtaposer. */
export function useLargeText(): boolean {
  return isLargeText(useWindowDimensions().fontScale);
}
