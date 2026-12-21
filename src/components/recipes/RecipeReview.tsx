import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';

import { CUSTOM_RECIPE_LIMITS } from '@/features/recipes/customRecipes';
import { useRecipeLog } from '@/features/recipes/RecipeLogProvider';
import { CHROME_FONT_SCALE, fontSize, makeStyles, MIN_TOUCH, PRESSED, radius, spacing, useTheme } from '@/theme';
import { haptics } from '@/utils/haptics';

const STARS = [1, 2, 3, 4, 5] as const;

/** Étoiles de 1 à 5 ; toucher la note actuelle l’efface. */
export function StarRating({
  value,
  onChange,
  size = 30,
}: {
  value?: number;
  onChange: (rating: number | null) => void;
  size?: number;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <View
      style={styles.stars}
      accessibilityRole="adjustable"
      accessibilityLabel="Votre note"
      accessibilityValue={{ text: value ? `${value} sur 5` : 'Pas de note' }}
    >
      {STARS.map((star) => {
        const on = (value ?? 0) >= star;
        return (
          <Pressable
            key={star}
            onPress={() => {
              haptics.select();
              onChange(value === star ? null : star);
            }}
            accessibilityRole="button"
            accessibilityLabel={`${star} étoile${star > 1 ? 's' : ''}`}
            accessibilityState={{ selected: value === star }}
            hitSlop={4}
            style={({ pressed }) => [styles.star, pressed && PRESSED]}
          >
            <Ionicons name={on ? 'star' : 'star-outline'} size={size} color={on ? colors.warning : colors.textSubtle} />
          </Pressable>
        );
      })}
    </View>
  );
}

/** « Votre avis » : note et mémo personnel, enregistrés sur le téléphone. */
export function RecipeReview({ recipeId, compact = false }: { recipeId: string; compact?: boolean }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const { notes, setNote } = useRecipeLog();
  const note = notes.get(recipeId);
  const [memo, setMemo] = useState(note?.memo ?? '');
  const [failed, setFailed] = useState(false);

  // Avis restauré ou modifié ailleurs : le champ suit (mise à jour pendant le rendu, sans effet).
  const [savedMemo, setSavedMemo] = useState(note?.memo);
  if (savedMemo !== note?.memo) {
    setSavedMemo(note?.memo);
    setMemo(note?.memo ?? '');
  }

  const save = (changes: { rating?: number | null; memo?: string }) => {
    setFailed(false);
    setNote(recipeId, changes).catch(() => setFailed(true));
  };

  return (
    <View style={[styles.card, compact && styles.compact]}>
      <Text style={styles.title} maxFontSizeMultiplier={CHROME_FONT_SCALE}>
        {compact ? 'Notez la recette' : 'Votre avis'}
      </Text>
      <StarRating value={note?.rating} onChange={(rating) => save({ rating })} />
      {compact ? null : (
        <TextInput
          value={memo}
          onChangeText={setMemo}
          onEndEditing={() => {
            if (memo.trim() !== (note?.memo ?? '')) save({ memo });
          }}
          placeholder="Votre mémo : moins de sel, cuisson plus longue…"
          placeholderTextColor={colors.textSubtle}
          multiline
          maxLength={CUSTOM_RECIPE_LIMITS.memo}
          accessibilityLabel="Mémo personnel sur la recette"
          style={styles.memo}
        />
      )}
      {failed ? <Text style={styles.error}>L’enregistrement a échoué. Réessayez.</Text> : null}
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: spacing.lg, gap: spacing.sm, marginTop: spacing.lg },
  compact: { backgroundColor: 'transparent', alignItems: 'center', padding: spacing.sm },
  title: { fontSize: fontSize.bodyLarge, fontWeight: '800', color: colors.text },
  stars: { flexDirection: 'row', gap: spacing.xs },
  star: { minWidth: MIN_TOUCH, minHeight: MIN_TOUCH, alignItems: 'center', justifyContent: 'center' },
  memo: {
    minHeight: 72,
    backgroundColor: colors.background,
    borderRadius: radius.md,
    padding: spacing.md,
    fontSize: fontSize.body,
    color: colors.text,
    textAlignVertical: 'top',
  },
  error: { fontSize: fontSize.caption, color: colors.danger },
}));
