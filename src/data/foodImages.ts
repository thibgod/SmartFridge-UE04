/**
 * Catalogue des aliments courants et photos des recettes et conseils. Les photos viennent de la
 * photothèque intégrée (data/photoLibrary : CC0 en grande majorité, choisies une à une pour donner
 * envie). Pour un produit absent de ce catalogue, une recherche Wikipédia prend le relais.
 */

import type { PhotoKey } from '@/data/photoLibrary';
import type { ProductCategory } from '@/types/product';

export interface CatalogEntry {
  /**
   * Mots-clés reconnus dans le **nom principal** du produit (voir utils/foodName) :
   * « beurre » reconnaît « Beurre doux » mais pas « Petits pains au beurre ».
   */
  keywords: string[];
  /** Catégorie proposée automatiquement quand l’utilisateur tape ce nom. */
  category: ProductCategory;
  /** Photo de la photothèque intégrée ; absente = la recherche Wikipédia prend le relais. */
  photo?: PhotoKey;
}

/**
 * Aliments : la première entrée reconnue l’emporte. Les noms composés (« pomme de terre »,
 * « pâte à tartiner », « lait de coco »…) sont des mots à part entière et ne se confondent
 * pas avec « pomme », « pâte » ou « lait ».
 */
export const FOOD_IMAGES: readonly CatalogEntry[] = [
  // Noms composés et produits transformés, avant leurs ingrédients
  { keywords: ['pomme de terre', 'patate', 'patate douce'], category: 'feculents', photo: 'pomme-de-terre' },
  { keywords: ['pate a tartiner', 'confiture', 'miel', 'chocolat', 'nutella'], category: 'autre' },
  { keywords: ['salade de fruit'], category: 'fruits_legumes' },
  { keywords: ['pain au chocolat', 'pain aux raisin', 'croissant', 'viennoiserie', 'brioche'], category: 'feculents' },
  {
    keywords: [
      'riz au lait',
      'creme dessert',
      'creme brulee',
      'creme caramel',
      'creme anglaise',
      'dessert',
      'flan',
      'mousse',
      'liegeois',
    ],
    category: 'produits_laitiers',
  },
  { keywords: ['pate brisee', 'pate feuilletee', 'pate sablee', 'pate a pizza', 'pate a crepe'], category: 'autre' },
  { keywords: ['creme glacee'], category: 'autre' },
  { keywords: ['lait de coco', 'lait d amande', 'lait d avoine', 'lait de soja', 'creme de soja'], category: 'autre' },
  { keywords: ['sauce', 'ketchup', 'mayonnaise', 'moutarde', 'pesto', 'vinaigrette'], category: 'autre' },
  { keywords: ['jus', 'nectar'], category: 'autre', photo: 'jus' },
  { keywords: ['soda', 'eau', 'biere', 'vin', 'cafe', 'the', 'sirop'], category: 'autre' },
  { keywords: ['chips', 'biscuit', 'gateau', 'cookie', 'bonbon', 'glace', 'cereale'], category: 'autre' },
  {
    keywords: ['pizza', 'tarte', 'tourte', 'houmous', 'taboule', 'sandwich', 'wrap', 'nem', 'sushi'],
    category: 'plats_prepares',
  },
  { keywords: ['fruit de mer'], category: 'viande_poisson', photo: 'fruit-de-mer' },
  {
    keywords: [
      'salade composee',
      'salade de pate',
      'salade de riz',
      'salade de lentille',
      'salade de pomme de terre',
      'salade nicoise',
    ],
    category: 'plats_prepares',
  },
  // Fruits et légumes
  { keywords: ['petit poi'], category: 'fruits_legumes', photo: 'petit-pois' },
  { keywords: ['haricot vert', 'haricot'], category: 'fruits_legumes', photo: 'haricot-vert' },
  { keywords: ['banane'], category: 'fruits_legumes', photo: 'banane' },
  { keywords: ['pomme'], category: 'fruits_legumes', photo: 'pomme' },
  { keywords: ['poire'], category: 'fruits_legumes', photo: 'poire' },
  { keywords: ['fraise'], category: 'fruits_legumes', photo: 'fraise' },
  { keywords: ['orange', 'clementine', 'mandarine'], category: 'fruits_legumes', photo: 'orange' },
  { keywords: ['citron'], category: 'fruits_legumes', photo: 'citron' },
  { keywords: ['raisin'], category: 'fruits_legumes', photo: 'raisin' },
  { keywords: ['kiwi'], category: 'fruits_legumes', photo: 'kiwi' },
  { keywords: ['abricot'], category: 'fruits_legumes', photo: 'abricot' },
  { keywords: ['prune'], category: 'fruits_legumes', photo: 'prune' },
  { keywords: ['mangue'], category: 'fruits_legumes', photo: 'mangue' },
  { keywords: ['avocat'], category: 'fruits_legumes', photo: 'avocat' },
  { keywords: ['tomate'], category: 'fruits_legumes', photo: 'tomate' },
  { keywords: ['courgette'], category: 'fruits_legumes', photo: 'courgette' },
  { keywords: ['aubergine'], category: 'fruits_legumes', photo: 'aubergine' },
  { keywords: ['carotte'], category: 'fruits_legumes', photo: 'carotte' },
  { keywords: ['poivron'], category: 'fruits_legumes', photo: 'poivron' },
  { keywords: ['concombre'], category: 'fruits_legumes', photo: 'concombre' },
  { keywords: ['salade', 'laitue', 'roquette', 'mache'], category: 'fruits_legumes', photo: 'salade' },
  { keywords: ['epinard'], category: 'fruits_legumes', photo: 'epinard' },
  { keywords: ['poireau'], category: 'fruits_legumes', photo: 'poireau' },
  { keywords: ['brocoli'], category: 'fruits_legumes', photo: 'brocoli' },
  { keywords: ['chou-fleur', 'chou fleur'], category: 'fruits_legumes', photo: 'chou-fleur' },
  { keywords: ['chou'], category: 'fruits_legumes', photo: 'chou' },
  { keywords: ['oignon', 'echalote', 'ail'], category: 'fruits_legumes', photo: 'oignon' },
  { keywords: ['champignon'], category: 'fruits_legumes', photo: 'champignon' },
  { keywords: ['compote'], category: 'fruits_legumes' },
  { keywords: ['fruits rouge', 'myrtille', 'framboise', 'cerise'], category: 'fruits_legumes', photo: 'fruits-rouges' },
  {
    keywords: [
      'fruit',
      'legume',
      'melon',
      'pasteque',
      'ananas',
      'peche',
      'nectarine',
      'betterave',
      'navet',
      'radis',
      'celeri',
      'fenouil',
      'endive',
      'potiron',
      'courge',
      'asperge',
      'artichaut',
      'herbe',
      'persil',
      'basilic',
      'coriandre',
      'ciboulette',
    ],
    category: 'fruits_legumes',
  },
  // Viande et poisson
  { keywords: ['poulet', 'escalope', 'dinde', 'volaille', 'canard', 'pintade'], category: 'viande_poisson', photo: 'poulet' },
  { keywords: ['jambon'], category: 'viande_poisson', photo: 'jambon' },
  { keywords: ['lardon', 'bacon'], category: 'viande_poisson', photo: 'lardon' },
  {
    keywords: ['viande hachee', 'steak hache', 'hache', 'boeuf', 'steak', 'bavette', 'entrecote'],
    category: 'viande_poisson',
    photo: 'viande-hachee',
  },
  {
    keywords: ['saucisse', 'saucisson', 'charcuterie', 'chorizo', 'merguez', 'rillette', 'terrine'],
    category: 'viande_poisson',
    photo: 'saucisse',
  },
  { keywords: ['saumon'], category: 'viande_poisson', photo: 'saumon' },
  { keywords: ['thon'], category: 'viande_poisson', photo: 'thon' },
  { keywords: ['crevette', 'gambas'], category: 'viande_poisson', photo: 'crevette' },
  {
    keywords: [
      'cote de boeuf',
      'cote de porc',
      'porc',
      'veau',
      'agneau',
      'roti',
      'cote',
      'viande',
      'poisson',
      'cabillaud',
      'colin',
      'merlu',
      'sardine',
      'maquereau',
      'truite',
      'moule',
      'surimi',
    ],
    category: 'viande_poisson',
  },
  // Produits laitiers et œufs
  { keywords: ['creme fraiche', 'creme'], category: 'produits_laitiers', photo: 'creme' },
  {
    keywords: ['yaourt', 'yogourt', 'fromage blanc', 'skyr', 'petit suisse', 'faisselle'],
    category: 'produits_laitiers',
    photo: 'yaourt',
  },
  { keywords: ['mozzarella'], category: 'produits_laitiers', photo: 'mozzarella' },
  { keywords: ['feta'], category: 'produits_laitiers', photo: 'feta' },
  { keywords: ['chevre', 'fromage de chevre'], category: 'produits_laitiers', photo: 'chevre' },
  {
    keywords: [
      'fromage',
      'emmental',
      'gruyere',
      'comte',
      'camembert',
      'brie',
      'parmesan',
      'raclette',
      'roquefort',
      'reblochon',
      'mascarpone',
      'ricotta',
    ],
    category: 'produits_laitiers',
    photo: 'fromage',
  },
  { keywords: ['beurre', 'margarine'], category: 'produits_laitiers', photo: 'beurre' },
  { keywords: ['lait'], category: 'produits_laitiers', photo: 'lait' },
  { keywords: ['oeuf'], category: 'produits_laitiers', photo: 'oeuf' },
  // Féculents
  { keywords: ['lentille', 'pois chiche', 'flageolet'], category: 'feculents', photo: 'lentille' },
  { keywords: ['riz'], category: 'feculents', photo: 'riz' },
  {
    keywords: ['pate', 'spaghetti', 'penne', 'fusilli', 'tagliatelle', 'macaroni', 'coquillette', 'gnocchi', 'ravioli'],
    category: 'feculents',
    photo: 'pates',
  },
  { keywords: ['pain', 'baguette', 'pain de mie'], category: 'feculents', photo: 'pain' },
  { keywords: ['farine'], category: 'feculents', photo: 'farine' },
  { keywords: ['semoule', 'couscous', 'quinoa', 'boulgour', 'ble', 'polenta', 'tortilla'], category: 'feculents' },
  // Plats préparés
  { keywords: ['lasagne'], category: 'plats_prepares', photo: 'lasagne' },
  { keywords: ['quiche'], category: 'plats_prepares', photo: 'quiche' },
  { keywords: ['soupe', 'veloute', 'potage', 'gaspacho'], category: 'plats_prepares', photo: 'soupe' },
  { keywords: ['surgele'], category: 'autre', photo: 'surgele' },
  {
    keywords: ['plat prepare', 'plat cuisine', 'reste', 'gratin', 'hachis', 'chili', 'curry', 'paella', 'couscous royal'],
    category: 'plats_prepares',
    photo: 'plat-prepare',
  },
];

/** Recettes : une photo par recette intégrée. */
export const RECIPE_IMAGES: Readonly<Record<string, PhotoKey>> = {
  'soupe-legumes': 'r-soupe-legumes',
  gratin: 'r-gratin',
  omelette: 'r-omelette',
  quiche: 'r-quiche',
  smoothie: 'r-smoothie',
  'riz-saute': 'r-riz-saute',
  'salade-composee': 'r-salade-composee',
  'poelee-legumes': 'r-poelee-legumes',
  'pain-perdu': 'r-pain-perdu',
  compote: 'pomme',
  'pates-creme': 'r-pates-creme',
  hachis: 'r-hachis',
  'cake-sale': 'r-cake-sale',
  'plat-revisite': 'r-plat-revisite',
  crumble: 'r-crumble',
  'banana-bread': 'r-banana-bread',
  'pudding-pain': 'r-pudding-pain',
  croutons: 'r-croutons',
  'pesto-fanes': 'r-pesto-fanes',
  'curry-legumes': 'r-curry-legumes',
  'pizza-restes': 'r-pizza-restes',
  croque: 'r-croque',
  gaspacho: 'r-gaspacho',
  ratatouille: 'r-ratatouille',
  chili: 'r-chili',
  'riz-au-lait': 'r-riz-au-lait',
  crepes: 'r-crepes',
  'gateau-yaourt': 'r-gateau-yaourt',
  bouillon: 'r-bouillon',
  'salade-pates': 'r-salade-pates',
  bruschetta: 'r-bruschetta',
  papillote: 'r-papillote',
  galettes: 'r-galettes',
  wraps: 'r-wraps',
  shakshuka: 'r-shakshuka',
  minestrone: 'r-minestrone',
  clafoutis: 'r-clafoutis',
  houmous: 'r-houmous',
  dahl: 'r-dahl',
  risotto: 'r-risotto',
  'tarte-fine': 'r-tarte-fine',
  'nouilles-sautees': 'r-nouilles-sautees',
  tortilla: 'r-tortilla',
  'pommes-farcies': 'r-pommes-farcies',
  'pancakes-banane': 'r-pancakes',
};

/** Conseils : une photo d’ambiance par fiche. */
export const TIP_IMAGES: Readonly<Record<string, PhotoKey>> = {
  dlc: 't-dlc',
  ddm: 't-ddm',
  rangement: 't-rangement',
  congelation: 't-congelation',
  'encore-bon': 't-encore-bon',
  reflexes: 't-reflexes',
};
