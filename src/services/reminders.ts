import { Platform } from 'react-native';

import { planReminders, REMINDERS_LIST_NAME } from '@/features/shopping/remindersExport';
import type { ShoppingItem } from '@/types/shopping';
import { normalizeText } from '@/utils/text';

type CalendarModule = typeof import('expo-calendar');

/**
 * App Rappels d’Apple (iPhone et iPad uniquement). Tout reste sur l’appareil : SmartFridge écrit dans
 * Rappels, qui se synchronise ensuite selon les réglages iCloud de la personne. Module natif chargé
 * prudemment : absent sur le web, sur Android et dans une version de développement trop ancienne.
 */
function loadModule(): CalendarModule | null {
  if (Platform.OS !== 'ios') return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('expo-calendar') as CalendarModule;
  } catch {
    return null;
  }
}

const calendar = loadModule();

export const supportsReminders = calendar !== null;

export type RemindersResult =
  { status: 'sent'; added: number; alreadyThere: number; listName: string } | { status: 'denied' } | { status: 'unavailable' };

async function findOrCreateList(module: CalendarModule) {
  const lists = await module.getCalendars(module.EntityTypes.REMINDER);
  const wanted = normalizeText(REMINDERS_LIST_NAME);
  const existing = lists.find((list) => normalizeText(list.title) === wanted && list.allowsModifications);
  if (existing) return existing;
  // Nouvelle liste dans le même compte qu’une liste existante (iCloud ou « Sur mon iPhone »).
  const sourceId = lists.find((list) => list.allowsModifications)?.source?.id;
  return module.createCalendar({
    title: REMINDERS_LIST_NAME,
    entityType: module.EntityTypes.REMINDER,
    ...(sourceId ? { sourceId } : {}),
  });
}

/** Ajoute les articles restant à acheter à la liste « Courses » de Rappels, sans doublon. */
export async function sendToReminders(items: readonly ShoppingItem[]): Promise<RemindersResult> {
  if (!calendar) return { status: 'unavailable' };
  const permission = await calendar.requestRemindersPermissions();
  if (!permission.granted) return { status: 'denied' };

  const list = await findOrCreateList(calendar);
  const pending = await list.listReminders(null, null, calendar.ReminderStatus.INCOMPLETE);
  const plan = planReminders(
    items,
    pending.map((reminder) => reminder.title ?? ''),
  );
  for (const title of plan.toCreate) {
    await list.createReminder({ title });
  }
  return { status: 'sent', added: plan.toCreate.length, alreadyThere: plan.alreadyThere, listName: REMINDERS_LIST_NAME };
}
