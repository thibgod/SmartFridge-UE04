#!/usr/bin/env node
/**
 * Régénère src/data/photoLibrary.ts : la photothèque intégrée à l’app (aliments, recettes, conseils).
 *
 *   node scripts/build-photo-library.mjs
 *
 * Source : assets/photos/sources.json (une entrée par photo : auteur, licence, page d’origine) et
 * assets/photos/<clé>.webp. Les photos ont été choisies à l’œil sur Openverse (openverse.org), surtout
 * parmi des banques en CC0 (rawpixel, StockSnap, WordPress Photos), recadrées en 4:3 et compressées
 * en WebP (640 px pour les aliments, 900 px pour les recettes et les conseils).
 * Pour ajouter ou remplacer une photo : déposer le .webp, compléter sources.json, relancer ce script.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const sources = JSON.parse(readFileSync(join(root, 'assets/photos/sources.json'), 'utf8'));
const FREE = /^(CC0|CC BY|Public domain)/;

const lines = [];
for (const key of Object.keys(sources).sort()) {
  const { author, license, licenseUrl, page } = sources[key];
  if (!existsSync(join(root, `assets/photos/${key}.webp`))) throw new Error(`Photo manquante : assets/photos/${key}.webp`);
  if (!author || !FREE.test(license) || !page) throw new Error(`Crédit incomplet ou licence non libre : ${key}`);
  const credit = { author, license, ...(licenseUrl ? { licenseUrl } : {}), page };
  lines.push(
    `  ${JSON.stringify(key)}: { asset: require('../../assets/photos/${key}.webp'), credit: ${JSON.stringify(credit)} },`,
  );
}

const output = `// Fichier généré par scripts/build-photo-library.mjs : ne pas modifier à la main.
import type { ImageCredit } from '@/types/content';

/** Photo embarquée dans l’app : aucune requête réseau, affichage immédiat, même hors ligne. */
export interface LibraryPhoto {
  /** Module d’image (require) à passer tel quel à expo-image. */
  asset: number;
  credit: ImageCredit;
}

export const PHOTO_LIBRARY = {
${lines.join('\n')}
} satisfies Record<string, LibraryPhoto>;

export type PhotoKey = keyof typeof PHOTO_LIBRARY;
`;
writeFileSync(join(root, 'src/data/photoLibrary.ts'), output);
console.log(`${Object.keys(sources).length} photos → src/data/photoLibrary.ts`);
