import type { SQLiteDatabase } from 'expo-sqlite';

import { parseCustomRecipe } from '@/features/recipes/customRecipes';
import type { Recipe } from '@/types/content';
import type { CookedEntry, MealPlanEntry, RecipeNote } from '@/types/recipeLog';
import { createId } from '@/utils/id';
import { inTransaction } from '@/storage/transaction';

interface MealRow {
  id: string;
  recipe_id: string;
  day: string;
  servings: number;
  added_at: string;
}

const toMeal = (row: MealRow): MealPlanEntry => ({
  id: row.id,
  recipeId: row.recipe_id,
  day: row.day as MealPlanEntry['day'],
  servings: row.servings,
  addedAt: row.added_at,
});

interface NoteRow {
  recipe_id: string;
  rating: number | null;
  memo: string | null;
  updated_at: string;
}

const toNote = (row: NoteRow): RecipeNote => ({
  recipeId: row.recipe_id,
  ...(row.rating ? { rating: row.rating } : {}),
  ...(row.memo ? { memo: row.memo } : {}),
  updatedAt: row.updated_at,
});

const UPSERT_NOTE = 'INSERT OR REPLACE INTO recipe_notes (recipe_id, rating, memo, updated_at) VALUES (?, ?, ?, ?)';
const UPSERT_CUSTOM =
  'INSERT INTO custom_recipes (id, data, created_at, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at';

const INSERT_MEAL = 'INSERT OR IGNORE INTO meal_plan (id, recipe_id, day, servings, added_at) VALUES (?, ?, ?, ?, ?)';

interface HistoryRow {
  id: string;
  recipe_id: string;
  cooked_at: string;
  saved_count: number;
}

/** Favoris et historique des recettes, stockés localement. */
export function createRecipeLogRepository(db: SQLiteDatabase) {
  return {
    async getFavorites(): Promise<string[]> {
      const rows = await db.getAllAsync<{ recipe_id: string }>('SELECT recipe_id FROM recipe_favorites ORDER BY added_at DESC');
      return rows.map((row) => row.recipe_id);
    },

    async setFavorite(recipeId: string, favorite: boolean): Promise<void> {
      if (favorite) {
        await db.runAsync(
          'INSERT OR IGNORE INTO recipe_favorites (recipe_id, added_at) VALUES (?, ?)',
          recipeId,
          new Date().toISOString(),
        );
      } else {
        await db.runAsync('DELETE FROM recipe_favorites WHERE recipe_id = ?', recipeId);
      }
    },

    async getHistory(): Promise<CookedEntry[]> {
      const rows = await db.getAllAsync<HistoryRow>('SELECT * FROM recipe_history ORDER BY cooked_at DESC');
      return rows.map((row) => ({ id: row.id, recipeId: row.recipe_id, cookedAt: row.cooked_at, savedCount: row.saved_count }));
    },

    async logCooked(recipeId: string, savedCount: number): Promise<CookedEntry> {
      const entry: CookedEntry = { id: createId(), recipeId, cookedAt: new Date().toISOString(), savedCount };
      await db.runAsync(
        'INSERT INTO recipe_history (id, recipe_id, cooked_at, saved_count) VALUES (?, ?, ?, ?)',
        entry.id,
        entry.recipeId,
        entry.cookedAt,
        entry.savedCount,
      );
      return entry;
    },

    async removeEntry(id: string): Promise<void> {
      await db.runAsync('DELETE FROM recipe_history WHERE id = ?', id);
    },

    async getMealPlan(): Promise<MealPlanEntry[]> {
      const rows = await db.getAllAsync<MealRow>('SELECT * FROM meal_plan ORDER BY day, added_at');
      return rows.map(toMeal);
    },

    async planMeal(recipeId: string, day: MealPlanEntry['day'], servings: number): Promise<MealPlanEntry> {
      const entry: MealPlanEntry = { id: createId(), recipeId, day, servings, addedAt: new Date().toISOString() };
      await db.runAsync(INSERT_MEAL, entry.id, entry.recipeId, entry.day, entry.servings, entry.addedAt);
      return entry;
    },

    async updateMealServings(id: string, servings: number): Promise<void> {
      await db.runAsync('UPDATE meal_plan SET servings = ? WHERE id = ?', servings, id);
    },

    async removeMeals(ids: readonly string[]): Promise<void> {
      if (ids.length === 0) return;
      await db.runAsync(`DELETE FROM meal_plan WHERE id IN (${ids.map(() => '?').join(', ')})`, ...ids);
    },

    async getNotes(): Promise<RecipeNote[]> {
      const rows = await db.getAllAsync<NoteRow>('SELECT * FROM recipe_notes');
      return rows.map(toNote);
    },

    /** Enregistre l’avis ; un avis vide (sans note ni mémo) est effacé. */
    async setNote(note: RecipeNote): Promise<void> {
      if (!note.rating && !note.memo) {
        await db.runAsync('DELETE FROM recipe_notes WHERE recipe_id = ?', note.recipeId);
        return;
      }
      await db.runAsync(UPSERT_NOTE, note.recipeId, note.rating ?? null, note.memo ?? null, note.updatedAt);
    },

    async getCustomRecipes(): Promise<Recipe[]> {
      const rows = await db.getAllAsync<{ data: string }>('SELECT data FROM custom_recipes ORDER BY created_at DESC');
      return rows.flatMap((row) => {
        try {
          const recipe = parseCustomRecipe(JSON.parse(row.data));
          return recipe ? [recipe] : [];
        } catch {
          return [];
        }
      });
    },

    async saveCustomRecipe(recipe: Recipe): Promise<void> {
      const now = new Date().toISOString();
      await db.runAsync(UPSERT_CUSTOM, recipe.id, JSON.stringify(recipe), now, now);
    },

    /** Supprime la recette perso et tout ce qui s’y rapporte (favori, avis, repas prévus). */
    async deleteCustomRecipe(id: string): Promise<void> {
      await inTransaction(db, async (txn) => {
        await txn.runAsync('DELETE FROM custom_recipes WHERE id = ?', id);
        await txn.runAsync('DELETE FROM recipe_favorites WHERE recipe_id = ?', id);
        await txn.runAsync('DELETE FROM recipe_notes WHERE recipe_id = ?', id);
        await txn.runAsync('DELETE FROM meal_plan WHERE recipe_id = ?', id);
      });
    },

    async restore(
      favorites: readonly string[],
      history: readonly CookedEntry[],
      mode: 'replace' | 'merge',
      mealPlan: readonly MealPlanEntry[] = [],
      customRecipes: readonly Recipe[] = [],
      notes: readonly RecipeNote[] = [],
    ): Promise<void> {
      await inTransaction(db, async (txn) => {
        if (mode === 'replace') {
          await txn.runAsync('DELETE FROM recipe_favorites');
          await txn.runAsync('DELETE FROM recipe_history');
          await txn.runAsync('DELETE FROM meal_plan');
          await txn.runAsync('DELETE FROM recipe_notes');
          await txn.runAsync('DELETE FROM custom_recipes');
        }
        const restoredAt = new Date().toISOString();
        for (const recipe of customRecipes) {
          await txn.runAsync(UPSERT_CUSTOM, recipe.id, JSON.stringify(recipe), restoredAt, restoredAt);
        }
        for (const note of notes) {
          await txn.runAsync(UPSERT_NOTE, note.recipeId, note.rating ?? null, note.memo ?? null, note.updatedAt);
        }
        for (const meal of mealPlan) {
          await txn.runAsync(INSERT_MEAL, meal.id, meal.recipeId, meal.day, meal.servings, meal.addedAt);
        }
        const now = new Date().toISOString();
        for (const recipeId of favorites) {
          await txn.runAsync('INSERT OR IGNORE INTO recipe_favorites (recipe_id, added_at) VALUES (?, ?)', recipeId, now);
        }
        for (const entry of history) {
          await txn.runAsync(
            'INSERT OR IGNORE INTO recipe_history (id, recipe_id, cooked_at, saved_count) VALUES (?, ?, ?, ?)',
            entry.id,
            entry.recipeId,
            entry.cookedAt,
            entry.savedCount,
          );
        }
      });
    },

    async clearAll(): Promise<void> {
      await db.runAsync('DELETE FROM recipe_favorites');
      await db.runAsync('DELETE FROM recipe_history');
      await db.runAsync('DELETE FROM meal_plan');
      await db.runAsync('DELETE FROM recipe_notes');
      await db.runAsync('DELETE FROM custom_recipes');
    },
  };
}
