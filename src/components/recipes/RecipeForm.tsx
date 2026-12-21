import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { TextField, Field } from '@/components/form/FormField';
import { ServingsStepper } from '@/components/recipes/ServingsStepper';
import { GlassButton } from '@/components/glass';
import { Chip } from '@/components/ui/Chip';
import { KeyboardSafeView } from '@/components/ui/KeyboardSafeView';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { RECIPE_TAGS } from '@/constants/recipes';
import {
  CUSTOM_RECIPE_ICONS,
  CUSTOM_RECIPE_LIMITS,
  validateDraft,
  type CustomRecipeDraft,
  type DraftErrors,
} from '@/features/recipes/customRecipes';
import { fontSize, makeStyles, MIN_TOUCH, PRESSED, radius, spacing, useTheme } from '@/theme';
import type { RecipeDifficulty, RecipeTag } from '@/types/content';
import { haptics } from '@/utils/haptics';

const TAGS = Object.keys(RECIPE_TAGS) as RecipeTag[];
const DIFFICULTIES = [
  { value: 'facile', label: 'Facile' },
  { value: 'moyen', label: 'Moyen' },
] as const satisfies readonly { value: RecipeDifficulty; label: string }[];

interface RecipeFormProps {
  initial: CustomRecipeDraft;
  submitLabel: string;
  onSubmit: (draft: CustomRecipeDraft) => Promise<void>;
}

/** Création et modification d’une recette perso : ingrédients et étapes une ligne à la fois. */
export function RecipeForm({ initial, submitLabel, onSubmit }: RecipeFormProps) {
  const { colors } = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const [draft, setDraft] = useState(initial);
  const [errors, setErrors] = useState<DraftErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [failed, setFailed] = useState(false);

  const set = <K extends keyof CustomRecipeDraft>(key: K, value: CustomRecipeDraft[K]) => {
    setDraft((current) => ({ ...current, [key]: value }));
    if (key in errors) setErrors((current) => ({ ...current, [key]: undefined }));
  };

  const toggleTag = (tag: RecipeTag) => {
    haptics.select();
    set('tags', draft.tags.includes(tag) ? draft.tags.filter((t) => t !== tag) : [...draft.tags, tag]);
  };

  const submit = async () => {
    const found = validateDraft(draft);
    setErrors(found);
    if (Object.keys(found).length > 0) {
      haptics.warning();
      return;
    }
    setSubmitting(true);
    setFailed(false);
    try {
      await onSubmit(draft);
    } catch {
      setFailed(true);
      setSubmitting(false);
    }
  };

  return (
    <KeyboardSafeView style={styles.flex}>
      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior="automatic"
      >
        <TextField
          label="Nom de la recette"
          required
          value={draft.title}
          onChangeText={(text) => set('title', text)}
          placeholder="Ex. : Tarte aux restes de légumes"
          maxLength={CUSTOM_RECIPE_LIMITS.title}
          error={errors.title}
          autoCapitalize="sentences"
        />
        <TextField
          label="Description"
          value={draft.description}
          onChangeText={(text) => set('description', text)}
          placeholder="En une phrase, ce qui la rend bonne"
          maxLength={CUSTOM_RECIPE_LIMITS.description}
          multiline
        />

        <Field label="Icône">
          <View style={styles.icons}>
            {CUSTOM_RECIPE_ICONS.map((icon) => {
              const selected = draft.icon === icon;
              return (
                <Pressable
                  key={icon}
                  onPress={() => {
                    haptics.select();
                    set('icon', icon);
                  }}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  accessibilityLabel={`Icône ${CUSTOM_RECIPE_ICONS.indexOf(icon) + 1}`}
                  style={({ pressed }) => [styles.icon, selected && styles.iconSelected, pressed && PRESSED]}
                >
                  <Ionicons name={icon} size={22} color={selected ? colors.onPrimary : colors.primary} />
                </Pressable>
              );
            })}
          </View>
        </Field>

        <View style={styles.row}>
          <View style={styles.flex}>
            <TextField
              label="Durée (min)"
              value={draft.durationMinutes ? String(draft.durationMinutes) : ''}
              onChangeText={(text) => set('durationMinutes', Number(text.replace(/\D/g, '').slice(0, 4)) || 0)}
              keyboardType="number-pad"
              placeholder="30"
            />
          </View>
          <Field label="Personnes">
            <ServingsStepper value={draft.servings} onChange={(value) => set('servings', value)} max={20} />
          </Field>
        </View>

        <Field label="Difficulté">
          <SegmentedControl segments={DIFFICULTIES} value={draft.difficulty} onChange={(value) => set('difficulty', value)} />
        </Field>

        <TextField
          label="Ingrédients"
          required
          value={draft.ingredientsText}
          onChangeText={(text) => set('ingredientsText', text)}
          placeholder={'Un par ligne, par exemple :\n200 g de farine\n3 œufs\n20 cl de crème\nfromage râpé (facultatif)'}
          multiline
          error={errors.ingredientsText}
          hint="Indiquez la quantité au début : SmartFridge l’adapte au nombre de personnes et reconnaît vos produits."
          autoCapitalize="none"
        />
        <TextField
          label="Étapes"
          required
          value={draft.stepsText}
          onChangeText={(text) => set('stepsText', text)}
          placeholder={
            'Une étape par ligne, par exemple :\nPréchauffez le four à 180 °C.\nMélangez la farine et les œufs.\nEnfournez 25 minutes.'
          }
          multiline
          error={errors.stepsText}
          hint="Une durée (« 25 minutes ») devient un minuteur en mode cuisine."
        />

        <Field label="Étiquettes">
          <View style={styles.tags}>
            {TAGS.map((tag) => (
              <Chip
                key={tag}
                size="sm"
                icon={RECIPE_TAGS[tag].icon}
                label={RECIPE_TAGS[tag].label}
                selected={draft.tags.includes(tag)}
                onPress={() => toggleTag(tag)}
              />
            ))}
          </View>
        </Field>

        <TextField
          label="Astuce anti-gaspi"
          value={draft.tip}
          onChangeText={(text) => set('tip', text)}
          placeholder="Ce qu’on peut ajouter ou remplacer"
          maxLength={CUSTOM_RECIPE_LIMITS.tip}
          multiline
        />
      </ScrollView>

      <View style={[styles.bottomBar, { paddingBottom: Math.max(insets.bottom, spacing.md) }]}>
        {failed ? (
          <Text style={styles.error} accessibilityRole="alert">
            L’enregistrement a échoué. Réessayez.
          </Text>
        ) : null}
        <GlassButton
          label={submitLabel}
          onPress={() => void submit()}
          loading={submitting}
          size="lg"
          icon="checkmark"
          variant="prominent"
        />
      </View>
    </KeyboardSafeView>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  flex: { flex: 1 },
  content: { padding: spacing.lg, paddingBottom: spacing.xxl, width: '100%', maxWidth: 680, alignSelf: 'center' },
  row: { flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' },
  icons: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  icon: {
    width: MIN_TOUCH,
    height: MIN_TOUCH,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primarySoft,
  },
  iconSelected: { backgroundColor: colors.primary },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  bottomBar: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm, gap: spacing.sm },
  error: { fontSize: fontSize.body, color: colors.danger, textAlign: 'center' },
}));
