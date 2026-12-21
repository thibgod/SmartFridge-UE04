import { router } from 'expo-router';

import { RecipeForm } from '@/components/recipes/RecipeForm';
import { useToast } from '@/features/feedback/ToastProvider';
import { buildCustomRecipe, EMPTY_DRAFT } from '@/features/recipes/customRecipes';
import { useRecipeLog } from '@/features/recipes/RecipeLogProvider';
import { haptics } from '@/utils/haptics';

/** Nouvelle recette perso : elle rejoint le classement anti-gaspi comme les recettes intégrées. */
export default function NewRecipeScreen() {
  const { saveCustomRecipe } = useRecipeLog();
  const { showToast } = useToast();
  return (
    <RecipeForm
      initial={EMPTY_DRAFT}
      submitLabel="Créer la recette"
      onSubmit={async (draft) => {
        const id = await saveCustomRecipe((newId) => buildCustomRecipe(draft, newId));
        haptics.success();
        router.replace({ pathname: '/recipe/[id]', params: { id } });
        showToast({ tone: 'success', message: 'Recette ajoutée à « Mes recettes ».' });
      }}
    />
  );
}
