/**
 * Remplacements courants quand un ingrédient manque : on cuisine avec ce qu’on a au lieu
 * d’acheter. Clés et produits sans accents ; `note` précise le dosage ou l’usage.
 */
export interface Substitution {
  /** Mots qui désignent l’ingrédient manquant (« creme », « creme fraiche »). */
  keys: string[];
  options: { name: string; /** Produits du frigo qui conviennent. */ match: string[]; note?: string }[];
}

export const SUBSTITUTIONS: readonly Substitution[] = [
  {
    keys: ['creme', 'creme fraiche', 'creme liquide'],
    options: [
      { name: 'yaourt nature', match: ['yaourt'], note: 'hors du feu, pour ne pas trancher' },
      { name: 'fromage blanc', match: ['fromage blanc', 'faisselle'] },
      { name: 'lait + un peu de beurre', match: ['lait'] },
      { name: 'lait de coco', match: ['lait de coco', 'coco'] },
    ],
  },
  {
    keys: ['lait'],
    options: [
      { name: 'boisson végétale', match: ['boisson', 'lait d avoine', 'lait de soja', 'lait d amande'] },
      { name: 'crème allongée d’eau', match: ['creme'], note: 'moitié crème, moitié eau' },
      { name: 'yaourt allongé d’eau', match: ['yaourt'] },
    ],
  },
  {
    keys: ['beurre'],
    options: [
      { name: 'huile', match: ['huile'], note: '¾ du poids de beurre' },
      { name: 'margarine', match: ['margarine'] },
      { name: 'compote', match: ['compote'], note: 'dans les gâteaux, moitié du poids' },
    ],
  },
  {
    keys: ['oeuf', 'oeufs'],
    options: [
      { name: 'banane écrasée', match: ['banane'], note: '½ banane par œuf, dans un gâteau' },
      { name: 'compote', match: ['compote'], note: '60 g par œuf, dans un gâteau' },
      { name: 'yaourt', match: ['yaourt'], note: '60 g par œuf' },
    ],
  },
  {
    keys: ['fromage rape', 'fromage', 'parmesan', 'gruyere', 'emmental', 'mozzarella'],
    options: [
      {
        name: 'un autre fromage',
        match: ['fromage', 'comte', 'cheddar', 'emmental', 'gruyere', 'mozzarella', 'chevre', 'feta', 'raclette', 'parmesan'],
      },
      { name: 'chapelure + beurre', match: ['chapelure', 'pain'], note: 'pour gratiner' },
    ],
  },
  {
    keys: ['pain', 'pain rassis', 'pain de mie', 'baguette'],
    options: [
      { name: 'biscottes', match: ['biscotte'] },
      { name: 'pain de mie', match: ['pain de mie'] },
      { name: 'brioche', match: ['brioche'], note: 'pour une version sucrée' },
    ],
  },
  {
    keys: ['riz'],
    options: [
      { name: 'pâtes courtes', match: ['pate', 'coquillette', 'penne'] },
      { name: 'semoule', match: ['semoule', 'couscous'] },
      { name: 'quinoa', match: ['quinoa'] },
    ],
  },
  {
    keys: ['pates', 'pate'],
    options: [
      { name: 'riz', match: ['riz'] },
      { name: 'gnocchis', match: ['gnocchi'] },
      { name: 'pommes de terre', match: ['pomme de terre'] },
    ],
  },
  {
    keys: ['oignon', 'oignons'],
    options: [
      { name: 'échalote', match: ['echalote'] },
      { name: 'poireau', match: ['poireau'] },
      { name: 'oignon nouveau', match: ['oignon nouveau', 'cebette'] },
    ],
  },
  {
    keys: ['citron'],
    options: [
      { name: 'citron vert', match: ['citron vert'] },
      { name: 'vinaigre', match: ['vinaigre'], note: 'quelques gouttes' },
      { name: 'orange', match: ['orange'] },
    ],
  },
  {
    keys: ['jambon', 'lardons'],
    options: [
      { name: 'reste de poulet', match: ['poulet', 'dinde'] },
      { name: 'saumon fumé', match: ['saumon'] },
      { name: 'champignons', match: ['champignon'], note: 'version végétarienne' },
    ],
  },
  {
    keys: ['tomates', 'tomate', 'tomates concassees', 'coulis de tomate'],
    options: [
      { name: 'concentré de tomate', match: ['concentre'], note: '1 c. à s. + un peu d’eau' },
      { name: 'sauce tomate', match: ['sauce tomate', 'coulis', 'passata'] },
      { name: 'poivron', match: ['poivron'] },
    ],
  },
  {
    keys: ['farine'],
    options: [
      { name: 'maïzena', match: ['maizena', 'fecule'], note: 'moitié moins pour épaissir' },
      { name: 'poudre d’amande', match: ['amande'], note: 'dans un gâteau' },
    ],
  },
  {
    keys: ['sucre'],
    options: [
      { name: 'miel', match: ['miel'], note: '¾ du poids de sucre' },
      { name: 'sirop d’érable', match: ['sirop'] },
      { name: 'banane bien mûre', match: ['banane'] },
    ],
  },
  {
    keys: ['yaourt', 'yaourts'],
    options: [
      { name: 'fromage blanc', match: ['fromage blanc', 'faisselle'] },
      { name: 'crème fraîche', match: ['creme'] },
      { name: 'skyr', match: ['skyr'] },
    ],
  },
];
