import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SearchBar } from '@/components/SearchBar';
import { RecipeImage } from '@/components/recipes/RecipeImage';
import { useToast } from '@/features/feedback/ToastProvider';
import { usePlaceProducts } from '@/features/places/usePlaceProducts';
import { isRecipeLocked } from '@/features/premium/limits';
import { usePremium } from '@/features/premium/PremiumProvider';
import { canPlanOn, defaultPlanServings, planDayLabel, planDays, PLAN_SERVINGS } from '@/features/recipes/mealPlan';
import { recipeMatchesQuery } from '@/features/recipes/recipeIngredients';
import { useRecipeLog } from '@/features/recipes/RecipeLogProvider';
import { rankRecipes, type RecipeMatch } from '@/features/recipes/recipeMatching';
import { useSettings } from '@/features/settings/SettingsProvider';
import { useLayout } from '@/hooks/useLayout';
import { useToday } from '@/hooks/useToday';
import { fontSize, makeStyles, MIN_TOUCH, PRESSED, radius, spacing, useTheme } from '@/theme';
import type { Recipe } from '@/types/content';
import { isValidLocalDate, parseLocalDate } from '@/utils/date';
import { haptics } from '@/utils/haptics';
import { goBack } from '@/utils/navigation';
import { pluralize } from '@/utils/text';

/**
 * Ajouter un repas à « Ma semaine ». Deux chemins :
 * - depuis un jour du planning (`day`) : on choisit la recette ;
 * - depuis une fiche recette (`recipeId`, `servings`) : on choisit le jour.
 */
export default function AddMealScreen() {
  const params = useLocalSearchParams<{ day?: string; recipeId?: string; servings?: string }>();
  const today = useToday();
  const recipe = useRecipeLog().findRecipe(params.recipeId ?? '');
  if (recipe) return <PickDay recipe={recipe} servings={Number(params.servings)} today={today} />;
  const day = params.day && isValidLocalDate(params.day) && params.day >= today ? params.day : today;
  return <PickRecipe day={day} today={today} />;
}

function useAddMeal() {
  const { planMeal } = useRecipeLog();
  const { showToast } = useToast();
  return async (recipe: Recipe, day: string, servings: number, today: string) => {
    try {
      await planMeal(recipe.id, day, servings);
      haptics.success();
      goBack();
      showToast({ tone: 'success', message: `${recipe.title} : prévu ${planDayLabel(day, today).toLowerCase()}.` });
    } catch {
      showToast({ tone: 'error', message: 'L’enregistrement a échoué. Réessayez.' });
    }
  };
}

function PickRecipe({ day, today }: { day: string; today: string }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const { gutter } = useLayout();
  const products = usePlaceProducts();
  const { settings } = useSettings();
  const { isPremium, showPaywall } = usePremium();
  const add = useAddMeal();
  const { allRecipes } = useRecipeLog();
  const [query, setQuery] = useState('');

  // Mêmes priorités que l’onglet Recettes : d’abord ce qui sauve les produits qui périment.
  const ranked = useMemo(
    () => rankRecipes(allRecipes, products, parseLocalDate(today), settings.urgentThresholdDays),
    [allRecipes, products, today, settings.urgentThresholdDays],
  );
  const visible = ranked.filter((match) => recipeMatchesQuery(match.recipe, query));

  const choose = (match: RecipeMatch) => {
    if (isRecipeLocked(match.recipe.id, isPremium)) {
      showPaywall('recipes');
      return;
    }
    void add(match.recipe, day, defaultPlanServings(settings.household, match.recipe), today);
  };

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      contentContainerStyle={[styles.content, { paddingHorizontal: gutter, paddingBottom: insets.bottom + spacing.xxl }]}
    >
      <Text
        style={styles.intro}
      >{`Repas pour ${planDayLabel(day, today).toLowerCase()}. Les recettes qui utilisent vos produits pressés sont en premier.`}</Text>
      <SearchBar value={query} onChangeText={setQuery} placeholder="Rechercher une recette ou un ingrédient" />
      <View style={styles.card}>
        {visible.length === 0 ? <Text style={[styles.meta, styles.empty]}>Aucune recette ne correspond.</Text> : null}
        {visible.map((match, index) => {
          const locked = isRecipeLocked(match.recipe.id, isPremium);
          const urgent = match.urgentProducts.length > 0;
          const caption = urgent
            ? `Utilise : ${match.urgentProducts.map((p) => p.name).join(', ')}`
            : `${match.coverage.have}/${match.coverage.total} ingrédients en stock`;
          return (
            <Pressable
              key={match.recipe.id}
              onPress={() => choose(match)}
              accessibilityRole="button"
              accessibilityLabel={`${match.recipe.title}${locked ? ', recette Premium' : ''}. ${caption}`}
              style={({ pressed }) => [styles.row, index > 0 && styles.border, pressed && PRESSED]}
            >
              <RecipeImage recipe={match.recipe} iconSize={20} style={styles.thumb} />
              <View style={styles.flex}>
                <Text style={styles.title}>{match.recipe.title}</Text>
                <Text style={[styles.meta, urgent && styles.urgent]} numberOfLines={1}>
                  {caption}
                </Text>
              </View>
              <Ionicons
                name={locked ? 'lock-closed' : 'add-circle-outline'}
                size={22}
                color={locked ? colors.textMuted : colors.primary}
              />
            </Pressable>
          );
        })}
      </View>
    </ScrollView>
  );
}

function PickDay({ recipe, servings, today }: { recipe: Recipe; servings: number; today: string }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const { gutter } = useLayout();
  const { mealPlan } = useRecipeLog();
  const add = useAddMeal();
  const days = useMemo(() => planDays(today), [today]);
  const portions = Number.isFinite(servings)
    ? Math.min(PLAN_SERVINGS.max, Math.max(PLAN_SERVINGS.min, Math.round(servings)))
    : recipe.servings;

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={[styles.content, { paddingHorizontal: gutter, paddingBottom: insets.bottom + spacing.xxl }]}
    >
      <Text style={styles.intro}>{`${recipe.title}, ${pluralize(portions, 'personne')}. Quel jour ?`}</Text>
      <View style={styles.card}>
        {days.map((day, index) => {
          const count = mealPlan.filter((meal) => meal.day === day).length;
          const already = mealPlan.some((meal) => meal.day === day && meal.recipeId === recipe.id);
          const full = !canPlanOn(mealPlan, day);
          const label = planDayLabel(day, today);
          const meta = already
            ? 'Déjà prévu ce jour-là'
            : full
              ? 'Journée complète'
              : count > 0
                ? pluralize(count, 'repas prévu', 'repas prévus')
                : 'Rien de prévu';
          return (
            <Pressable
              key={day}
              disabled={full}
              onPress={() => void add(recipe, day, portions, today)}
              accessibilityRole="button"
              accessibilityState={{ disabled: full }}
              accessibilityLabel={`${label}, ${meta}`}
              style={({ pressed }) => [styles.row, index > 0 && styles.border, full && styles.disabled, pressed && PRESSED]}
            >
              <View style={styles.icon}>
                <Ionicons name="calendar-outline" size={20} color={colors.primary} />
              </View>
              <View style={styles.flex}>
                <Text style={styles.title}>{label}</Text>
                <Text style={styles.meta}>{meta}</Text>
              </View>
              {full ? null : <Ionicons name="add-circle-outline" size={22} color={colors.primary} />}
            </Pressable>
          );
        })}
      </View>
    </ScrollView>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  flex: { flex: 1 },
  content: { gap: spacing.lg, paddingTop: spacing.md },
  intro: { fontSize: fontSize.body, color: colors.textMuted, lineHeight: 22 },
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, minHeight: MIN_TOUCH },
  border: { borderTopWidth: 1, borderTopColor: colors.border },
  disabled: { opacity: 0.5 },
  // Photo de la recette en vignette (icône en attendant qu’elle charge).
  thumb: { width: 48, height: 48, borderRadius: radius.md },
  icon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontSize: fontSize.body, fontWeight: '600', color: colors.text },
  meta: { fontSize: fontSize.caption, color: colors.textMuted },
  urgent: { color: colors.warning },
  empty: { padding: spacing.lg },
}));
