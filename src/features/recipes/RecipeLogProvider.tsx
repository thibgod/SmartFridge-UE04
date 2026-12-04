import { useSQLiteContext } from 'expo-sqlite';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type PropsWithChildren } from 'react';

import { createRecipeLogRepository } from '@/repositories/recipeLogRepository';
import type { LocalDateString } from '@/types/product';
import type { CookedEntry, MealPlanEntry, RecipeStats } from '@/types/recipeLog';
import { todayLocalDate } from '@/utils/date';

import { stalePlanEntries } from './mealPlan';

interface RecipeLogContextValue {
  favorites: ReadonlySet<string>;
  history: CookedEntry[];
  toggleFavorite: (recipeId: string) => Promise<boolean>;
  logCooked: (recipeId: string, savedCount: number) => Promise<CookedEntry>;
  removeEntry: (id: string) => Promise<void>;
  statsFor: (recipeId: string) => RecipeStats;
  /** Repas prévus (« Ma semaine »). */
  mealPlan: MealPlanEntry[];
  planMeal: (recipeId: string, day: LocalDateString, servings: number) => Promise<MealPlanEntry>;
  setMealServings: (id: string, servings: number) => Promise<void>;
  removeMeals: (ids: readonly string[]) => Promise<void>;
  restoreLog: (
    favorites: readonly string[],
    history: readonly CookedEntry[],
    mode: 'replace' | 'merge',
    mealPlan?: readonly MealPlanEntry[],
  ) => Promise<void>;
  clearLog: () => Promise<void>;
}

const RecipeLogContext = createContext<RecipeLogContextValue | null>(null);

/** Favoris et historique des recettes cuisinées (local, comme le reste des données). */
export function RecipeLogProvider({ children }: PropsWithChildren) {
  const db = useSQLiteContext();
  const repository = useMemo(() => createRecipeLogRepository(db), [db]);
  const [favorites, setFavorites] = useState<ReadonlySet<string>>(new Set());
  const [history, setHistory] = useState<CookedEntry[]>([]);
  const [mealPlan, setMealPlan] = useState<MealPlanEntry[]>([]);

  const refresh = useCallback(async () => {
    const [fav, hist, plan] = await Promise.all([repository.getFavorites(), repository.getHistory(), repository.getMealPlan()]);
    setFavorites(new Set(fav));
    setHistory(hist);
    setMealPlan(plan);
  }, [repository]);

  // Chargement initial (même schéma que la liste de courses : l’état n’est écrit qu’au retour de la lecture).
  useEffect(() => {
    let active = true;
    Promise.all([repository.getFavorites(), repository.getHistory(), repository.getMealPlan()])
      .then(async ([fav, hist, plan]) => {
        // Les repas passés depuis plus d’une semaine ne servent plus : on les efface au lancement.
        const stale = stalePlanEntries(plan, todayLocalDate());
        if (stale.length > 0) await repository.removeMeals(stale.map((entry) => entry.id));
        if (!active) return;
        setFavorites(new Set(fav));
        setHistory(hist);
        setMealPlan(plan.filter((entry) => !stale.includes(entry)));
      })
      .catch((error: unknown) => console.warn('[SmartFridge] Historique des recettes illisible', error));
    return () => {
      active = false;
    };
  }, [repository]);

  const toggleFavorite = useCallback(
    async (recipeId: string) => {
      const next = !favorites.has(recipeId);
      await repository.setFavorite(recipeId, next);
      await refresh();
      return next;
    },
    [favorites, repository, refresh],
  );

  const logCooked = useCallback(
    async (recipeId: string, savedCount: number) => {
      const entry = await repository.logCooked(recipeId, savedCount);
      await refresh();
      return entry;
    },
    [repository, refresh],
  );

  const removeEntry = useCallback(
    async (id: string) => {
      await repository.removeEntry(id);
      await refresh();
    },
    [repository, refresh],
  );

  const statsFor = useCallback(
    (recipeId: string): RecipeStats => {
      const entries = history.filter((entry) => entry.recipeId === recipeId);
      return { timesCooked: entries.length, lastCookedAt: entries[0]?.cookedAt };
    },
    [history],
  );

  const planMeal = useCallback(
    async (recipeId: string, day: LocalDateString, servings: number) => {
      const entry = await repository.planMeal(recipeId, day, servings);
      await refresh();
      return entry;
    },
    [repository, refresh],
  );

  const setMealServings = useCallback(
    async (id: string, servings: number) => {
      await repository.updateMealServings(id, servings);
      await refresh();
    },
    [repository, refresh],
  );

  const removeMeals = useCallback(
    async (ids: readonly string[]) => {
      await repository.removeMeals(ids);
      await refresh();
    },
    [repository, refresh],
  );

  const restoreLog = useCallback(
    async (fav: readonly string[], hist: readonly CookedEntry[], mode: 'replace' | 'merge', plan?: readonly MealPlanEntry[]) => {
      await repository.restore(fav, hist, mode, plan);
      await refresh();
    },
    [repository, refresh],
  );

  const clearLog = useCallback(async () => {
    await repository.clearAll();
    await refresh();
  }, [repository, refresh]);

  const value = useMemo(
    () => ({
      favorites,
      history,
      toggleFavorite,
      logCooked,
      removeEntry,
      statsFor,
      mealPlan,
      planMeal,
      setMealServings,
      removeMeals,
      restoreLog,
      clearLog,
    }),
    [
      favorites,
      history,
      toggleFavorite,
      logCooked,
      removeEntry,
      statsFor,
      mealPlan,
      planMeal,
      setMealServings,
      removeMeals,
      restoreLog,
      clearLog,
    ],
  );

  return <RecipeLogContext.Provider value={value}>{children}</RecipeLogContext.Provider>;
}

export function useRecipeLog(): RecipeLogContextValue {
  const context = useContext(RecipeLogContext);
  if (!context) throw new Error('useRecipeLog doit être utilisé dans <RecipeLogProvider>.');
  return context;
}
