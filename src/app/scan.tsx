import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import { router } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Linking, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { EmptyState } from '@/components/EmptyState';
import { GlassButton, GlassSurface } from '@/components/glass';
import { fontSize, makeStyles, radius, spacing, useTheme } from '@/theme';
import { glassRadius } from '@/theme/liquidGlass';
import { isPlausibleBarcode, normalizeBarcode } from '@/services/openFoodFacts/client';
import { goBack } from '@/utils/navigation';

/** Codes des produits alimentaires de grande consommation. */
const BARCODE_TYPES = ['ean13', 'ean8', 'upc_a', 'upc_e'] as const;

export default function ScanScreen() {
  const { colors } = useTheme();
  const styles = useStyles();
  const [permission, requestPermission] = useCameraPermissions();
  const [torch, setTorch] = useState(false);
  // Écran plein modal : marges de sécurité appliquées explicitement.
  const insets = useSafeAreaInsets();
  const safePadding = { paddingTop: insets.top, paddingBottom: insets.bottom };
  const handled = useRef(false);

  const goToForm = useCallback((barcode?: string) => {
    // Revient au formulaire d’ajout s’il est ouvert, sinon l’ouvre à la place du scanner.
    router.dismissTo({
      pathname: '/product/new',
      params: barcode ? { barcode, scanId: String(Date.now()) } : {},
    });
  }, []);

  const handleScanned = useCallback(
    ({ data }: BarcodeScanningResult) => {
      const code = normalizeBarcode(data);
      if (handled.current || !isPlausibleBarcode(code)) return;
      handled.current = true;
      goToForm(code);
    },
    [goToForm],
  );

  if (!permission) {
    return (
      <View style={[styles.fill, styles.center]}>
        <ActivityIndicator color={colors.onPrimary} size="large" />
      </View>
    );
  }

  if (!permission.granted) {
    return (
      <View style={[styles.fill, styles.permission, safePadding]}>
        <EmptyState
          icon="camera-outline"
          title="Accès à l’appareil photo"
          message={
            permission.canAskAgain
              ? 'SmartFridge utilise l’appareil photo uniquement pour lire le code-barres. Aucune image n’est enregistrée ni envoyée.'
              : 'L’accès à l’appareil photo est désactivé. Vous pouvez l’autoriser dans les réglages, ou saisir le code-barres à la main.'
          }
          action={
            <>
              {permission.canAskAgain ? (
                <GlassButton
                  variant="prominent"
                  label="Autoriser l’appareil photo"
                  icon="camera"
                  onPress={() => void requestPermission()}
                  size="lg"
                />
              ) : (
                <GlassButton
                  variant="prominent"
                  label="Ouvrir les réglages"
                  icon="settings-outline"
                  onPress={() => void Linking.openSettings()}
                  size="lg"
                />
              )}
              <GlassButton label="Saisir le code à la main" icon="keypad-outline" onPress={() => goToForm()} />
              <GlassButton label="Annuler" onPress={goBack} />
            </>
          }
        />
      </View>
    );
  }

  return (
    <View style={styles.fill}>
      <CameraView
        style={StyleSheet.absoluteFill}
        facing="back"
        enableTorch={torch}
        barcodeScannerSettings={{ barcodeTypes: [...BARCODE_TYPES] }}
        onBarcodeScanned={handleScanned}
      />

      <View style={[styles.overlay, safePadding]} pointerEvents="box-none">
        <View style={styles.topBar}>
          <GlassButton icon="close" iconOnly label="Fermer le scanner" onPress={goBack} />
          <GlassButton
            icon={torch ? 'flashlight' : 'flashlight-outline'}
            iconOnly
            variant={torch ? 'prominent' : 'glass'}
            label={torch ? 'Éteindre la lampe' : 'Allumer la lampe'}
            onPress={() => setTorch((value) => !value)}
          />
        </View>

        <View style={styles.frameWrapper} pointerEvents="none">
          <View style={styles.frame} />
          <GlassSurface material="clear" radius={glassRadius.pill} style={styles.hintPill}>
            <Text style={styles.hint}>Placez le code-barres dans le cadre</Text>
          </GlassSurface>
        </View>

        <View style={styles.bottom}>
          <GlassButton label="Saisir le code à la main" icon="keypad-outline" size="lg" onPress={() => goToForm()} />
        </View>
      </View>
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  fill: { flex: 1, backgroundColor: '#000000' },
  center: { alignItems: 'center', justifyContent: 'center' },
  // Pas de fond : le fond d’ambiance de la pile passe derrière le verre.
  permission: { backgroundColor: 'transparent', justifyContent: 'center' },
  overlay: { flex: 1, justifyContent: 'space-between' },
  topBar: { flexDirection: 'row', justifyContent: 'space-between', padding: spacing.lg },
  frameWrapper: { alignItems: 'center', gap: spacing.lg },
  frame: {
    width: '78%',
    aspectRatio: 1.6,
    borderWidth: 3,
    borderColor: '#FFFFFF',
    borderRadius: radius.xl,
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  hintPill: { paddingHorizontal: spacing.lg, paddingVertical: spacing.sm },
  hint: { color: colors.text, fontSize: fontSize.bodyLarge, fontWeight: '600', textAlign: 'center' },
  bottom: { padding: spacing.lg },
}));
