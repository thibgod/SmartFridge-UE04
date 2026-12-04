import type { ShoppingItem } from '@/types/shopping';
import { normalizeText } from '@/utils/text';

/** Liste de l’app Rappels où partent les courses (créée si elle n’existe pas). */
export const REMINDERS_LIST_NAME = 'Courses';

/** Titre d’un rappel : « Pommes (1 kg) », ou le nom seul sans quantité. */
export function reminderTitle(item: Pick<ShoppingItem, 'name' | 'quantity'>): string {
  const quantity = item.quantity.trim();
  return quantity ? `${item.name} (${quantity})` : item.name;
}

/** Nom d’un rappel sans sa quantité ni accents : « Pommes (2 kg) » et « pommes » désignent le même article. */
export function reminderKey(title: string): string {
  return normalizeText(title.replace(/\s*\([^)]*\)\s*$/, ''));
}

export interface RemindersPlan {
  /** Titres des rappels à créer. */
  toCreate: string[];
  /** Articles ignorés : déjà dans la liste Rappels (pas encore cochés) ou en double dans la liste de courses. */
  alreadyThere: number;
}

/**
 * Rappels à créer pour les articles restant à acheter : un par article, sans doublon avec ce qui est
 * déjà dans la liste Rappels et pas encore coché (on peut donc renvoyer la liste sans tout dupliquer).
 */
export function planReminders(items: readonly ShoppingItem[], existingTitles: readonly string[]): RemindersPlan {
  const taken = new Set(existingTitles.map(reminderKey));
  const toCreate: string[] = [];
  let alreadyThere = 0;
  for (const item of items) {
    if (item.checked) continue;
    const key = reminderKey(item.name);
    if (!key) continue;
    if (taken.has(key)) {
      alreadyThere += 1;
      continue;
    }
    taken.add(key);
    toCreate.push(reminderTitle(item));
  }
  return { toCreate, alreadyThere };
}
