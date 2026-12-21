import { useLocalSearchParams } from 'expo-router';

import { EmptyState } from '@/components/EmptyState';
import { RecipeForm } from '@/components/recipes/RecipeForm';
import { Button } from '@/components/ui/Button';
import { buildCustomRecipe, draftFromRecipe } from '@/features/recipes/customRecipes';
import { useRecipeLog } from '@/features/recipes/RecipeLogProvider';
import { haptics } from '@/utils/haptics';
import { goBack } from '@/utils/navigation';

/** Modifier une recette perso (les recettes intégrées ne se modifient pas). */
export default function EditRecipeScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { findRecipe, saveCustomRecipe } = useRecipeLog();
  const recipe = findRecipe(id);
  if (!recipe?.custom) {
    return (
      <EmptyState
        icon="help-circle-outline"
        title="Recette introuvable"
        message="Seules vos propres recettes peuvent être modifiées."
        action={<Button label="Retour" onPress={goBack} />}
      />
    );
  }
  return (
    <RecipeForm
      initial={draftFromRecipe(recipe)}
      submitLabel="Enregistrer"
      onSubmit={async (draft) => {
        await saveCustomRecipe((sameId) => buildCustomRecipe(draft, sameId), recipe.id);
        haptics.success();
        goBack();
      }}
    />
  );
}
