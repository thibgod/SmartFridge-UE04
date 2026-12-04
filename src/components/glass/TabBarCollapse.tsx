import { useIsFocused } from 'expo-router';
import { createContext, useContext, useEffect, useMemo, type PropsWithChildren } from 'react';
import {
  Easing,
  useAnimatedReaction,
  useReducedMotion,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import { nextTabBarState, TAB_BAR } from '@/theme/liquidGlass';

// Pas de ressort ici : un rebond sur la hauteur de la barre la fait « sautiller » à chaque réduction.
const MORPH = { duration: TAB_BAR.morphMs, easing: Easing.bezier(0.23, 1, 0.32, 1) };

interface TabBarCollapse {
  /** 0 = barre dépliée, 1 = réduite (animé, lu par la barre sur le fil d’interface). */
  progress: SharedValue<number>;
  /** État visé, pour ne relancer le ressort qu’au changement. */
  collapsed: SharedValue<boolean>;
}

const TabBarCollapseContext = createContext<TabBarCollapse | null>(null);

/** Partage l’état de la barre d’onglets entre les écrans (qui défilent) et la barre (qui se réduit). */
export function TabBarCollapseProvider({ children }: PropsWithChildren) {
  const progress = useSharedValue(0);
  const collapsed = useSharedValue(false);
  const value = useMemo(() => ({ progress, collapsed }), [progress, collapsed]);
  return <TabBarCollapseContext.Provider value={value}>{children}</TabBarCollapseContext.Provider>;
}

/** Avancement de la réduction (0 → 1) pour la barre ; 0 hors des onglets. */
export function useTabBarCollapseProgress(): SharedValue<number> | undefined {
  return useContext(TabBarCollapseContext)?.progress;
}

/**
 * À appeler par chaque écran d’onglet avec son défilement : la barre se réduit quand on descend et se
 * déplie quand on remonte, comme sur iOS 26. Calculé image par image sur le fil d’interface ; React
 * n’est pas sollicité. En arrivant sur un onglet, la barre se déplie.
 */
export function useCollapseTabBarOnScroll(scrollY: SharedValue<number>) {
  const context = useContext(TabBarCollapseContext);
  const reducedMotion = useReducedMotion();
  const focused = useIsFocused();
  const anchor = useSharedValue(0);

  useEffect(() => {
    if (!context || !focused) return;
    context.collapsed.set(false);
    anchor.set(scrollY.get());
    context.progress.set(reducedMotion ? 0 : withTiming(0, MORPH));
  }, [context, focused, reducedMotion, anchor, scrollY]);

  useAnimatedReaction(
    () => scrollY.get(),
    (y) => {
      if (!context || !focused) return;
      const collapsed = context.collapsed.get();
      const next = nextTabBarState(y, { collapsed, anchor: anchor.get() });
      anchor.set(next.anchor);
      if (next.collapsed === collapsed) return;
      context.collapsed.set(next.collapsed);
      const target = next.collapsed ? 1 : 0;
      context.progress.set(reducedMotion ? target : withTiming(target, MORPH));
    },
    [context, focused, reducedMotion, anchor],
  );
}
