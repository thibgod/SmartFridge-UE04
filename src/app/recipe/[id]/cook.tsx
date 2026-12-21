import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useKeepAwake } from 'expo-keep-awake';
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { EmptyState } from '@/components/EmptyState';
import { RecipeReview } from '@/components/recipes/RecipeReview';
import { Button } from '@/components/ui/Button';
import { GlassButton, GlassSurface } from '@/components/glass';
import { isRecipeLocked } from '@/features/premium/limits';
import { usePremium } from '@/features/premium/PremiumProvider';
import {
  addCookTimer,
  COOK_TIMER_PREFIX,
  cookTimerMessage,
  formatClock,
  remainingSeconds,
  type CookTimer,
} from '@/features/recipes/cookTimers';
import { formatIngredient, ingredientsForStep, stepTimerMinutes } from '@/features/recipes/recipeIngredients';
import { useCookRecipe } from '@/features/recipes/useCookRecipe';
import { useRecipeLog } from '@/features/recipes/RecipeLogProvider';
import { HEADING_FONT_SCALE, PRESSED, fontSize, makeStyles, radius, spacing, useTheme } from '@/theme';
import { glassRadius, withAlpha } from '@/theme/liquidGlass';
import type { Recipe } from '@/types/content';
import { cancelCookTimer, ensurePermission, scheduleCookTimer } from '@/services/notifications';
import { haptics } from '@/utils/haptics';
import { pluralize } from '@/utils/text';
import { goBack } from '@/utils/navigation';

export default function CookScreen() {
  const { id, servings } = useLocalSearchParams<{ id: string; servings?: string }>();
  const recipe = useRecipeLog().findRecipe(id);
  const { isPremium, showPaywall } = usePremium();
  if (recipe && isRecipeLocked(recipe.id, isPremium)) {
    return (
      <EmptyState
        icon="lock-closed-outline"
        title="Recette Premium"
        message="Le mode cuisine de cette recette est inclus dans SmartFridge Premium."
        action={
          <>
            <Button label="Découvrir Premium" icon="sparkles-outline" size="lg" onPress={() => showPaywall('recipes')} />
            <Button label="Retour" variant="ghost" onPress={goBack} />
          </>
        }
      />
    );
  }
  if (!recipe) {
    return (
      <EmptyState
        icon="help-circle-outline"
        title="Recette introuvable"
        message="Cette recette n’existe plus."
        action={<Button label="Retour" onPress={goBack} />}
      />
    );
  }
  const people = Number(servings);
  return <CookMode recipe={recipe} servings={Number.isFinite(people) && people > 0 ? people : recipe.servings} />;
}

type SpeechModule = typeof import('expo-speech');
/** Synthèse vocale du téléphone (hors ligne) ; absente d’une ancienne version de développement : pas de lecture. */
let speech: SpeechModule | null = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  speech = require('expo-speech') as SpeechModule;
} catch {
  speech = null;
}

/** Mode cuisine : une étape à la fois, en grand, l’écran reste allumé. */
function CookMode({ recipe, servings }: { recipe: Recipe; servings: number }) {
  useKeepAwake();
  const { colors } = useTheme();
  const styles = useStyles();
  // Même approche que le scanner et la présentation : SafeAreaView ne reçoit pas les marges en plein écran modal.
  const insets = useSafeAreaInsets();
  const { usable, selected, toggle, cooked } = useCookRecipe(recipe);
  // Étape -1 : ingrédients à préparer ; au-delà de la dernière : écran de fin.
  const [index, setIndex] = useState(-1);
  const [timers, setTimers] = useState<CookTimer[]>([]);
  const [now, setNow] = useState(() => Date.now());
  const [reading, setReading] = useState(false);
  const rung = useRef(new Set<string>());
  const [saved, setSaved] = useState<number | null>(null);
  const [error, setError] = useState(false);

  const total = recipe.steps.length;
  const finished = index >= total;
  const step = index >= 0 && !finished ? recipe.steps[index] : undefined;
  const stepMinutes = step ? stepTimerMinutes(step) : null;
  const stepIngredients = step ? ingredientsForStep(recipe, step) : [];
  const running = timers.length > 0;

  useEffect(() => {
    if (!running) return;
    const interval = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(interval);
  }, [running]);

  // Vibration une seule fois par minuteur terminé.
  useEffect(() => {
    for (const t of timers) {
      if (remainingSeconds(t, now) === 0 && !rung.current.has(t.id)) {
        rung.current.add(t.id);
        haptics.warning();
      }
    }
  }, [timers, now]);

  // En quittant le mode cuisine, les minuteurs ne doivent plus sonner.
  const timersRef = useRef(timers);
  useEffect(() => {
    timersRef.current = timers;
  }, [timers]);
  useEffect(
    () => () => {
      timersRef.current.forEach((t) => void cancelCookTimer(COOK_TIMER_PREFIX + t.id));
      speech?.stop();
    },
    [],
  );

  // Lecture à voix haute de l’étape affichée, en français, sur le téléphone.
  useEffect(() => {
    if (!reading || !speech) return;
    speech.stop();
    const text =
      index === -1
        ? `Sortez les ingrédients : ${recipe.ingredients
            .map((ingredient) => {
              const { amount, label } = formatIngredient(ingredient, servings, recipe.servings);
              return `${amount ?? ''} ${label}`.trim();
            })
            .join(', ')}.`
        : finished
          ? 'Bon appétit !'
          : `Étape ${index + 1}. ${step ?? ''}`;
    speech.speak(text, { language: 'fr-FR' });
  }, [reading, index, finished, step, recipe, servings]);

  const go = (next: number) => {
    haptics.select();
    setIndex(Math.min(total, Math.max(-1, next)));
  };

  const startTimer = async (minutes: number) => {
    haptics.light();
    const start = Date.now();
    const next = addCookTimer(timers, index, minutes, start);
    // Minuteurs remplacés ou écartés : leur notification ne doit plus sonner.
    timers.filter((t) => !next.includes(t)).forEach((t) => void cancelCookTimer(COOK_TIMER_PREFIX + t.id));
    setNow(start);
    setTimers(next);
    const added = next.find((t) => !timers.includes(t));
    if (!added) return;
    await ensurePermission().catch(() => undefined);
    const { title, body } = cookTimerMessage(recipe.title, index);
    await scheduleCookTimer(COOK_TIMER_PREFIX + added.id, added.endsAt, title, body);
  };

  const stopTimer = (timer: CookTimer) => {
    haptics.select();
    void cancelCookTimer(COOK_TIMER_PREFIX + timer.id);
    setTimers((current) => current.filter((t) => t.id !== timer.id));
  };

  const toggleReading = () => {
    haptics.select();
    if (reading) speech?.stop();
    setReading(!reading);
  };

  const finish = async () => {
    setError(false);
    try {
      setSaved(await cooked());
    } catch {
      setError(true);
    }
  };

  return (
    <View style={[styles.screen, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      <View style={styles.header}>
        <View style={styles.flex}>
          <Text style={styles.eyebrow}>Mode cuisine · {pluralize(servings, 'personne')}</Text>
          <Text style={styles.recipeTitle} numberOfLines={1}>
            {recipe.title}
          </Text>
        </View>
        {speech ? (
          <GlassButton
            icon={reading ? 'volume-high' : 'volume-mute-outline'}
            iconOnly
            label={reading ? 'Arrêter la lecture à voix haute' : 'Lire les étapes à voix haute'}
            onPress={toggleReading}
          />
        ) : null}
        <GlassButton icon="close" iconOnly label="Quitter le mode cuisine" onPress={goBack} />
      </View>

      <View style={styles.progress} accessibilityLabel={`Étape ${Math.max(0, index) + 1} sur ${total}`}>
        {recipe.steps.map((s, i) => (
          <View key={s} style={[styles.progressBar, i <= index && styles.progressDone]} />
        ))}
      </View>

      {timers.map((timer) => {
        const remaining = remainingSeconds(timer, now);
        const done = remaining === 0;
        return (
          <Pressable
            key={timer.id}
            onPress={() => stopTimer(timer)}
            accessibilityRole="button"
            accessibilityLabel={
              done
                ? `Minuteur de l’étape ${timer.step + 1} terminé, toucher pour fermer`
                : `Minuteur de l’étape ${timer.step + 1} : ${formatClock(remaining)}, toucher pour arrêter`
            }
            style={({ pressed }) => pressed && PRESSED}
          >
            {/* Minuteur sur une plaque de verre, teintée par l’accent quand c’est prêt. */}
            <GlassSurface material="regular" prominent={done} radius={glassRadius.control} style={styles.timerBanner}>
              <Ionicons name={done ? 'alarm' : 'timer-outline'} size={22} color={done ? colors.onPrimary : colors.primary} />
              <Text style={[styles.timerText, done && styles.timerTextDone]}>
                {done ? `C’est prêt ! (étape ${timer.step + 1})` : `${formatClock(remaining)} · étape ${timer.step + 1}`}
              </Text>
              <Ionicons name="close" size={18} color={done ? colors.onPrimary : colors.textMuted} />
            </GlassSurface>
          </Pressable>
        );
      })}

      <ScrollView contentContainerStyle={styles.body}>
        {index === -1 ? (
          <>
            <Text style={styles.stepLabel}>Avant de commencer</Text>
            <Text style={styles.prepTitle} maxFontSizeMultiplier={HEADING_FONT_SCALE}>
              Sortez les ingrédients
            </Text>
            {recipe.ingredients.map((ingredient, i) => {
              const { amount, label } = formatIngredient(ingredient, servings, recipe.servings);
              return (
                <View key={`${ingredient.name}-${i}`} style={styles.prepRow}>
                  <Ionicons name="ellipse" size={8} color={colors.primary} />
                  <Text style={[styles.prepText, ingredient.optional && styles.muted]}>
                    {amount ? <Text style={styles.bold}>{amount} </Text> : null}
                    {label}
                    {ingredient.optional ? ' (facultatif)' : ''}
                  </Text>
                </View>
              );
            })}
          </>
        ) : finished ? (
          <View style={styles.end}>
            <Ionicons name={saved === null ? 'restaurant' : 'checkmark-circle'} size={64} color={colors.primary} />
            <Text style={styles.prepTitle} maxFontSizeMultiplier={HEADING_FONT_SCALE}>
              {saved === null ? 'Bon appétit !' : 'C’est noté !'}
            </Text>
            {saved === null ? (
              <>
                {usable.length > 0 ? (
                  <>
                    <Text style={styles.endText}>Quels produits du frigo avez-vous utilisés ?</Text>
                    {usable.map((product) => {
                      const checked = selected.has(product.id);
                      return (
                        <Pressable
                          key={product.id}
                          onPress={() => toggle(product.id)}
                          accessibilityRole="checkbox"
                          accessibilityState={{ checked }}
                          style={({ pressed }) => [styles.useRow, pressed && PRESSED]}
                        >
                          <Ionicons
                            name={checked ? 'checkbox' : 'square-outline'}
                            size={24}
                            color={checked ? colors.primary : colors.textSubtle}
                          />
                          <Text style={styles.useText}>{product.name}</Text>
                        </Pressable>
                      );
                    })}
                  </>
                ) : (
                  <Text style={styles.endText}>Enregistrez la recette pour la retrouver dans votre historique.</Text>
                )}
                {error ? <Text style={styles.error}>L’enregistrement a échoué. Réessayez.</Text> : null}
              </>
            ) : (
              <>
                <Text style={styles.endText}>
                  {saved > 0
                    ? `${pluralize(saved, 'produit sauvé', 'produits sauvés')} du gaspillage. Bravo !`
                    : 'Recette ajoutée à votre historique.'}
                </Text>
                <RecipeReview recipeId={recipe.id} compact />
              </>
            )}
          </View>
        ) : (
          <>
            <Text style={styles.stepLabel}>
              Étape {index + 1} sur {total}
            </Text>
            <Text style={styles.stepText} accessibilityLiveRegion="polite" maxFontSizeMultiplier={HEADING_FONT_SCALE}>
              {step}
            </Text>
            {stepIngredients.length > 0 ? (
              <View style={styles.stepIngredients} accessibilityLabel="Quantités pour cette étape">
                {stepIngredients.map((ingredient) => {
                  const { amount, label } = formatIngredient(ingredient, servings, recipe.servings);
                  return (
                    <View key={ingredient.name} style={styles.stepIngredient}>
                      <Text style={styles.stepIngredientText}>
                        {amount ? <Text style={styles.bold}>{amount} </Text> : null}
                        {label}
                      </Text>
                    </View>
                  );
                })}
              </View>
            ) : null}
            {stepMinutes ? (
              <Button
                label={timers.some((t) => t.step === index) ? `Relancer ${stepMinutes} min` : `Minuteur ${stepMinutes} min`}
                icon="timer-outline"
                variant="tonal"
                size="lg"
                style={styles.timerButton}
                onPress={() => void startTimer(stepMinutes)}
              />
            ) : null}
          </>
        )}
      </ScrollView>

      <View style={styles.footer}>
        {finished && saved !== null ? (
          <GlassButton
            label="Terminer"
            icon="checkmark"
            size="lg"
            variant="prominent"
            style={styles.flex}
            onPress={() => router.dismissTo('/(tabs)/recipes')}
          />
        ) : finished ? (
          <>
            <GlassButton label="Retour" icon="chevron-back" size="lg" onPress={() => go(index - 1)} />
            <GlassButton
              label="J’ai cuisiné"
              icon="checkmark-done"
              size="lg"
              variant="prominent"
              style={styles.flex}
              onPress={() => void finish()}
            />
          </>
        ) : (
          <>
            <GlassButton label="Précédent" icon="chevron-back" size="lg" disabled={index === -1} onPress={() => go(index - 1)} />
            <GlassButton
              variant="prominent"
              label={index === -1 ? 'C’est parti' : index === total - 1 ? 'Terminer' : 'Suivant'}
              icon="chevron-forward"
              size="lg"
              style={styles.flex}
              onPress={() => go(index + 1)}
            />
          </>
        )}
      </View>
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  screen: { flex: 1 },
  flex: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg, paddingTop: spacing.sm },
  eyebrow: {
    fontSize: fontSize.caption,
    fontWeight: '800',
    color: colors.primary,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  recipeTitle: { fontSize: fontSize.title, fontWeight: '800', color: colors.text },
  progress: { flexDirection: 'row', gap: 4, paddingHorizontal: spacing.lg, marginTop: spacing.md },
  // Rail visible sur le fond d’ambiance (clair comme sombre) : teinte du texte très atténuée.
  progressBar: { flex: 1, height: 5, borderRadius: 3, backgroundColor: withAlpha(colors.text, 0.12) },
  progressDone: { backgroundColor: colors.primary },
  timerBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginHorizontal: spacing.lg,
    marginTop: spacing.md,
    padding: spacing.md,
  },
  timerText: { flex: 1, fontSize: fontSize.bodyLarge, fontWeight: '800', color: colors.text, fontVariant: ['tabular-nums'] },
  timerTextDone: { color: colors.onPrimary },
  body: { padding: spacing.xl, paddingBottom: spacing.xxl, width: '100%', maxWidth: 760, alignSelf: 'center', flexGrow: 1 },
  stepLabel: {
    fontSize: fontSize.caption,
    fontWeight: '800',
    color: colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  stepText: { fontSize: 28, lineHeight: 38, fontWeight: '600', color: colors.text, marginTop: spacing.md },
  timerButton: { marginTop: spacing.xl, alignSelf: 'flex-start' },
  stepIngredients: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.lg },
  stepIngredient: {
    backgroundColor: colors.primarySoft,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
  },
  stepIngredientText: { fontSize: fontSize.body, color: colors.text },
  prepTitle: {
    fontSize: fontSize.heading,
    fontWeight: '800',
    color: colors.text,
    marginTop: spacing.sm,
    marginBottom: spacing.md,
  },
  prepRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.sm },
  prepText: { flex: 1, fontSize: fontSize.bodyLarge, color: colors.text, lineHeight: 24 },
  bold: { fontWeight: '800' },
  muted: { color: colors.textMuted },
  end: { alignItems: 'center', gap: spacing.sm, paddingTop: spacing.xl },
  endText: {
    fontSize: fontSize.bodyLarge,
    color: colors.textMuted,
    textAlign: 'center',
    lineHeight: 24,
    marginBottom: spacing.sm,
  },
  useRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, alignSelf: 'stretch', paddingVertical: spacing.sm },
  useText: { fontSize: fontSize.bodyLarge, color: colors.text, fontWeight: '600' },
  error: { fontSize: fontSize.body, color: colors.danger },
  footer: {
    flexDirection: 'row',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
  },
}));
