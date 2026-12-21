import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ServingsStepper } from '@/components/recipes/ServingsStepper';
import { Button } from '@/components/ui/Button';
import { RecipeImage } from '@/components/recipes/RecipeImage';
import { useToast } from '@/features/feedback/ToastProvider';
import { canPlanOn, planDayLabel, planDays, planShopping, PLAN_SERVINGS, upcomingMeals } from '@/features/recipes/mealPlan';
import { useRecipeLog } from '@/features/recipes/RecipeLogProvider';
import { useShopping } from '@/features/shopping/ShoppingProvider';
import { useProducts } from '@/features/products/ProductsProvider';
import { useLayout } from '@/hooks/useLayout';
import { useToday } from '@/hooks/useToday';
import { CHROME_FONT_SCALE, fontSize, makeStyles, MIN_TOUCH, PRESSED, radius, spacing, useTheme } from '@/theme';
import type { MealPlanEntry } from '@/types/recipeLog';
import { parseLocalDate } from '@/utils/date';
import { haptics } from '@/utils/haptics';
import { pluralize } from '@/utils/text';

/** Ma semaine : les repas prévus jour par jour, et les courses qui vont avec. */
export default function MealPlanScreen() {
  const { colors } = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const { gutter } = useLayout();
  const today = useToday();
  const { mealPlan, setMealServings, removeMeals, allRecipes } = useRecipeLog();
  const recipesById = useMemo(() => new Map(allRecipes.map((recipe) => [recipe.id, recipe])), [allRecipes]);
  const { products } = useProducts();
  const { items, addItems } = useShopping();
  const { showToast } = useToast();
  const [notice, setNotice] = useState<string | null>(null);

  const days = useMemo(() => planDays(today), [today]);
  const meals = useMemo(() => upcomingMeals(mealPlan, today), [mealPlan, today]);
  const shopping = useMemo(
    () => planShopping(meals, recipesById, products, items, parseLocalDate(today)),
    [meals, recipesById, products, items, today],
  );

  const fail = () => showToast({ tone: 'error', message: 'L’enregistrement a échoué. Réessayez.' });

  const remove = (meal: MealPlanEntry) => {
    haptics.select();
    removeMeals([meal.id]).catch(fail);
  };

  const addToList = async () => {
    try {
      const { added } = await addItems(
        shopping.missing.map(({ name, quantity }) => ({ name, quantity, source: 'recipe' as const })),
      );
      haptics.success();
      setNotice(
        added.length > 0
          ? `${pluralize(added.length, 'ingrédient ajouté', 'ingrédients ajoutés')} à la liste de courses.`
          : 'Tout est déjà sur la liste.',
      );
    } catch {
      fail();
    }
  };

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={[styles.content, { paddingHorizontal: gutter, paddingBottom: insets.bottom + spacing.xxl }]}
    >
      <Text style={styles.intro}>
        Prévoyez vos repas des 7 prochains jours : SmartFridge prépare la liste de ce qui manque, sans ce que vous avez déjà.
      </Text>

      <View style={styles.shopCard}>
        <View style={styles.shopHeader}>
          <Ionicons name="cart-outline" size={22} color={colors.primary} />
          <Text style={styles.shopTitle} maxFontSizeMultiplier={CHROME_FONT_SCALE}>
            Courses de la semaine
          </Text>
        </View>
        <Text style={styles.shopText}>
          {shopping.mealCount === 0
            ? 'Ajoutez un repas pour voir ce qu’il vous manque.'
            : shopping.missing.length === 0
              ? `Rien à acheter pour ${pluralize(shopping.mealCount, 'repas prévu', 'repas prévus')} : tout est au frigo ou déjà sur la liste.`
              : `${pluralize(shopping.missing.length, 'ingrédient manque', 'ingrédients manquent')} pour ${pluralize(shopping.mealCount, 'repas prévu', 'repas prévus')} : ${shopping.missing
                  .slice(0, 4)
                  .map((ingredient) => ingredient.name.toLowerCase())
                  .join(', ')}${shopping.missing.length > 4 ? '…' : '.'}`}
        </Text>
        {shopping.missing.length > 0 ? (
          <Button label="Ajouter à la liste de courses" icon="cart" variant="tonal" onPress={() => void addToList()} />
        ) : null}
        {notice ? (
          <Text style={styles.notice} accessibilityLiveRegion="polite">
            {notice}
          </Text>
        ) : null}
      </View>

      {days.map((day) => {
        const dayMeals = meals.filter((meal) => meal.day === day);
        const label = planDayLabel(day, today);
        return (
          <View key={day} style={styles.day}>
            <Text style={styles.dayTitle} accessibilityRole="header" maxFontSizeMultiplier={CHROME_FONT_SCALE}>
              {label}
            </Text>
            <View style={styles.card}>
              {dayMeals.map((meal, index) => {
                const recipe = recipesById.get(meal.recipeId);
                if (!recipe) return null;
                return (
                  <View key={meal.id} style={[styles.meal, index > 0 && styles.border]}>
                    <Pressable
                      onPress={() => router.push({ pathname: '/recipe/[id]', params: { id: recipe.id } })}
                      accessibilityRole="button"
                      accessibilityLabel={`${recipe.title}, ${label}`}
                      accessibilityHint="Ouvre la recette"
                      style={({ pressed }) => [styles.mealMain, pressed && PRESSED]}
                    >
                      <RecipeImage recipe={recipe} iconSize={20} style={styles.thumb} />
                      <View style={styles.flex}>
                        <Text style={styles.mealTitle}>{recipe.title}</Text>
                        <Text style={styles.meta}>{`${recipe.durationMinutes} min`}</Text>
                      </View>
                    </Pressable>
                    <View style={styles.mealActions}>
                      <ServingsStepper
                        value={meal.servings}
                        min={PLAN_SERVINGS.min}
                        max={PLAN_SERVINGS.max}
                        onChange={(servings) => void setMealServings(meal.id, servings).catch(fail)}
                      />
                      <Pressable
                        onPress={() => remove(meal)}
                        accessibilityRole="button"
                        accessibilityLabel={`Retirer ${recipe.title} de ${label.toLowerCase()}`}
                        hitSlop={6}
                        style={({ pressed }) => [styles.removeButton, pressed && PRESSED]}
                      >
                        <Ionicons name="trash-outline" size={20} color={colors.danger} />
                      </Pressable>
                    </View>
                  </View>
                );
              })}
              {canPlanOn(meals, day) ? (
                <Pressable
                  onPress={() => router.push({ pathname: '/meal-plan/add', params: { day } })}
                  accessibilityRole="button"
                  accessibilityLabel={`Ajouter un repas, ${label.toLowerCase()}`}
                  style={({ pressed }) => [styles.add, dayMeals.length > 0 && styles.border, pressed && PRESSED]}
                >
                  <Ionicons name="add-circle-outline" size={22} color={colors.primary} />
                  <Text style={styles.addText} maxFontSizeMultiplier={CHROME_FONT_SCALE}>
                    {dayMeals.length > 0 ? 'Ajouter un autre repas' : 'Ajouter un repas'}
                  </Text>
                </Pressable>
              ) : null}
            </View>
          </View>
        );
      })}
    </ScrollView>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  flex: { flex: 1 },
  content: { gap: spacing.lg, paddingTop: spacing.md },
  intro: { fontSize: fontSize.body, color: colors.textMuted, lineHeight: 22 },
  shopCard: { backgroundColor: colors.primarySoft, borderRadius: radius.lg, padding: spacing.lg, gap: spacing.md },
  shopHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  shopTitle: { fontSize: fontSize.bodyLarge, fontWeight: '700', color: colors.text },
  shopText: { fontSize: fontSize.body, color: colors.text, lineHeight: 22 },
  notice: { fontSize: fontSize.caption, fontWeight: '600', color: colors.success },
  day: { gap: spacing.sm },
  dayTitle: { fontSize: fontSize.bodyLarge, fontWeight: '700', color: colors.text },
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, overflow: 'hidden' },
  border: { borderTopWidth: 1, borderTopColor: colors.border },
  meal: { padding: spacing.md, gap: spacing.sm },
  mealMain: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: MIN_TOUCH },
  mealActions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  // Photo de la recette en vignette (icône en attendant qu’elle charge).
  thumb: { width: 48, height: 48, borderRadius: radius.md },
  mealTitle: { fontSize: fontSize.body, fontWeight: '600', color: colors.text },
  meta: { fontSize: fontSize.caption, color: colors.textMuted },
  removeButton: { width: MIN_TOUCH, height: MIN_TOUCH, alignItems: 'center', justifyContent: 'center' },
  add: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.md, minHeight: MIN_TOUCH },
  addText: { fontSize: fontSize.body, fontWeight: '600', color: colors.primary },
}));
