import type { Recipe } from '@/types/content';
import { pluralize } from '@/utils/text';

import { formatIngredient } from './recipeIngredients';

/**
 * Recette en texte simple, pour Messages, Notes ou un courriel : quantités recalculées
 * pour `servings` personnes, étapes numérotées et astuce anti-gaspi.
 */
export function formatRecipeForSharing(recipe: Recipe, servings: number = recipe.servings): string {
  const ingredients = recipe.ingredients.map((ingredient) => {
    const { amount, label } = formatIngredient(ingredient, servings, recipe.servings);
    return `• ${amount ? `${amount} ` : ''}${label}${ingredient.optional ? ' (facultatif)' : ''}`;
  });
  const steps = recipe.steps.map((step, index) => `${index + 1}. ${step}`);
  const blocks = [
    `🍽️ ${recipe.title}`,
    `${recipe.durationMinutes} min · ${pluralize(servings, 'personne')}${recipe.description ? `\n${recipe.description}` : ''}`,
    ['Ingrédients', ...ingredients].join('\n'),
    ['Préparation', ...steps].join('\n'),
  ];
  if (recipe.tip) blocks.push(`💡 ${recipe.tip}`);
  blocks.push('Partagé depuis SmartFridge, l’app anti-gaspi.');
  return blocks.join('\n\n');
}
