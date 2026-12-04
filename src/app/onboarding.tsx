import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ServingsStepper } from '@/components/recipes/ServingsStepper';
import { GlassButton, GlassCard } from '@/components/glass';
import { HEADING_FONT_SCALE, fontSize, makeStyles, spacing, useTheme } from '@/theme';
import { useProducts } from '@/features/products/ProductsProvider';
import { useSettings } from '@/features/settings/SettingsProvider';
import type { IconName } from '@/types/content';
import { HOUSEHOLD_LIMITS, type Household } from '@/types/settings';
import { haptics } from '@/utils/haptics';
import { goBack } from '@/utils/navigation';

interface Step {
  icon: IconName;
  title: string;
  text: string;
  points: string[];
  /** Étape « Votre foyer » : les compteurs remplacent la liste de points. */
  household?: boolean;
}

const STEPS: Step[] = [
  {
    icon: 'leaf',
    title: 'Bienvenue dans SmartFridge',
    text: 'Le petit assistant qui vous aide à consommer avant de jeter.',
    points: [
      'Ajoutez vos produits en un geste : code-barres, ticket de caisse ou saisie rapide.',
      'Voyez d’un coup d’œil ce qui périme bientôt, même depuis l’écran d’accueil.',
      'Cuisinez ce qui doit l’être grâce aux recettes guidées, et faites vos courses sans doublon.',
    ],
  },
  {
    icon: 'lock-closed',
    title: 'Vos données restent chez vous',
    text: 'Pas de compte, pas de publicité, pas de suivi.',
    points: [
      'Votre inventaire est enregistré uniquement sur ce téléphone.',
      'Tickets, dates et photos sont lus directement sur le téléphone : rien n’est envoyé.',
      'Pour reconnaître ou illustrer un produit, seul son code-barres ou son nom est envoyé (Open Food Facts, Wikimedia).',
      'Vous pouvez exporter une sauvegarde quand vous le souhaitez.',
    ],
  },
  {
    icon: 'people',
    title: 'Combien êtes-vous à la maison ?',
    text: 'Pour vous proposer des quantités justes dans la liste de courses, sans vous pousser à trop acheter.',
    points: [],
    household: true,
  },
  {
    icon: 'notifications',
    title: 'Être prévenu à temps',
    text: 'Un rappel la veille de la date de péremption, à l’heure que vous choisissez.',
    points: [
      'Un seul rappel par jour, qui regroupe tous les produits concernés.',
      'Aucune notification publicitaire, seulement vos produits.',
      'Réglable à tout moment dans les réglages de l’app.',
    ],
  },
];

export default function OnboardingScreen() {
  const { colors } = useTheme();
  const styles = useStyles();
  // Dans un écran plein modal, les marges de sécurité sont appliquées explicitement.
  const insets = useSafeAreaInsets();
  const [index, setIndex] = useState(0);
  const { settings, updateSettings } = useSettings();
  const [household, setHousehold] = useState<Household>(() => settings.household ?? { adults: 2, children: 0 });
  const { requestNotifications } = useProducts();
  const step = STEPS[index] ?? STEPS[0]!;
  const isLast = index === STEPS.length - 1;

  const finish = (enableReminders: boolean) => {
    haptics.success();
    if (enableReminders) requestNotifications();
    void updateSettings({ onboardingDone: true });
    goBack();
  };

  return (
    <View style={[styles.screen, { paddingTop: insets.top + spacing.sm, paddingBottom: insets.bottom }]}>
      <View style={styles.top}>{!isLast ? <GlassButton label="Passer" size="sm" onPress={() => finish(false)} /> : null}</View>

      {/* Défilable : en très grand texte, le contenu ne passe plus sous les boutons. */}
      <ScrollView
        key={index}
        style={styles.flex}
        contentContainerStyle={[styles.body, styles.column]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.illustration}>
          <Ionicons name={step.icon} size={64} color={colors.primary} />
        </View>
        <Text maxFontSizeMultiplier={HEADING_FONT_SCALE} style={styles.title} accessibilityRole="header">
          {step.title}
        </Text>
        <Text style={styles.text}>{step.text}</Text>
        {step.household ? (
          <GlassCard style={styles.points}>
            <View style={styles.counter}>
              <Text style={styles.pointText}>Adultes et adolescents</Text>
              <ServingsStepper
                value={household.adults}
                min={HOUSEHOLD_LIMITS.adults.min}
                max={HOUSEHOLD_LIMITS.adults.max}
                unit={['adulte', 'adultes']}
                onChange={(adults) => setHousehold((h) => ({ ...h, adults }))}
              />
            </View>
            <View style={styles.counter}>
              <Text style={styles.pointText}>Enfants de moins de 12 ans</Text>
              <ServingsStepper
                value={household.children}
                min={HOUSEHOLD_LIMITS.children.min}
                max={HOUSEHOLD_LIMITS.children.max}
                unit={['enfant', 'enfants']}
                onChange={(children) => setHousehold((h) => ({ ...h, children }))}
              />
            </View>
            <Text style={styles.note}>Modifiable à tout moment dans les réglages, rubrique « Votre foyer ».</Text>
          </GlassCard>
        ) : (
          <GlassCard style={styles.points}>
            {step.points.map((point) => (
              <View key={point} style={styles.point}>
                <Ionicons name="checkmark-circle" size={22} color={colors.success} />
                <Text style={styles.pointText}>{point}</Text>
              </View>
            ))}
          </GlassCard>
        )}
      </ScrollView>

      <View style={[styles.bottom, styles.column]}>
        <View style={styles.dots} accessibilityLabel={`Étape ${index + 1} sur ${STEPS.length}`}>
          {STEPS.map((s, i) => (
            <View key={s.title} style={[styles.dot, i === index && styles.dotActive]} />
          ))}
        </View>
        {isLast ? (
          <>
            <GlassButton
              variant="prominent"
              label="Activer les rappels"
              icon="notifications-outline"
              size="lg"
              onPress={() => finish(true)}
            />
            <GlassButton label="Plus tard" onPress={() => finish(false)} />
          </>
        ) : (
          <GlassButton
            variant="prominent"
            label="Continuer"
            icon="arrow-forward"
            size="lg"
            onPress={() => {
              haptics.select();
              // Le foyer n’est enregistré que si la personne a vu la question et continué.
              if (step.household) void updateSettings({ household });
              setIndex((i) => i + 1);
            }}
          />
        )}
      </View>
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  // Pas de fond : le fond d’ambiance de la pile (halos) passe derrière le verre.
  screen: { flex: 1, paddingHorizontal: spacing.xl },
  top: { alignItems: 'flex-end', justifyContent: 'center', minHeight: 48 },
  flex: { flex: 1 },
  // iPad : une colonne de lecture, pas une page étirée sur toute la largeur.
  column: { width: '100%', maxWidth: 560, alignSelf: 'center' },
  body: { flexGrow: 1, justifyContent: 'center', gap: spacing.md, paddingVertical: spacing.md },
  illustration: {
    width: 128,
    height: 128,
    borderRadius: 64,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginBottom: spacing.lg,
  },
  title: { fontSize: fontSize.heading, fontWeight: '800', color: colors.text, textAlign: 'center' },
  text: { fontSize: fontSize.bodyLarge, color: colors.textMuted, textAlign: 'center', lineHeight: 24 },
  points: { marginTop: spacing.lg, gap: spacing.md },
  point: { flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' },
  pointText: { flex: 1, fontSize: fontSize.body, color: colors.text, lineHeight: 22 },
  counter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md, flexWrap: 'wrap' },
  note: { fontSize: fontSize.caption, color: colors.textMuted, lineHeight: 18 },
  bottom: { gap: spacing.sm, paddingTop: spacing.sm, paddingBottom: spacing.lg },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: spacing.sm, marginBottom: spacing.md },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.border },
  dotActive: { width: 24, backgroundColor: colors.primary },
}));
