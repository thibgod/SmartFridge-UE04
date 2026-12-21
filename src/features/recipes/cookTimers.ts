/** Minuteurs du mode cuisine : plusieurs à la fois, chacun lié à une étape. */
export interface CookTimer {
  id: string;
  /** Index de l’étape qui l’a lancé. */
  step: number;
  minutes: number;
  /** Fin du minuteur (millisecondes depuis 1970). */
  endsAt: number;
}

/** Nombre maximal de minuteurs simultanés : au-delà, l’écran deviendrait illisible. */
export const MAX_COOK_TIMERS = 3;

/** Préfixe des notifications de minuteur (les rappels de péremption ont le leur). */
export const COOK_TIMER_PREFIX = 'cook-timer-';

/** Ajoute un minuteur ; relancer celui d’une étape le remet à zéro au lieu d’en créer un second. */
export function addCookTimer(timers: readonly CookTimer[], step: number, minutes: number, now: number): CookTimer[] {
  const timer: CookTimer = { id: `${step}-${now}`, step, minutes, endsAt: now + minutes * 60_000 };
  const others = timers.filter((t) => t.step !== step);
  // Trop de minuteurs : on retire celui qui finit le plus tard… sauf s’il vient d’être demandé.
  const kept = [...others].sort((a, b) => a.endsAt - b.endsAt).slice(0, MAX_COOK_TIMERS - 1);
  return [...kept, timer].sort((a, b) => a.endsAt - b.endsAt);
}

/** Secondes restantes (jamais négatives). */
export const remainingSeconds = (timer: CookTimer, now: number): number => Math.max(0, Math.round((timer.endsAt - now) / 1000));

/** « 4:05 », « 1:02:30 » au-delà d’une heure. */
export function formatClock(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = String(seconds % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

/** Texte de la notification envoyée quand l’app est en arrière-plan. */
export function cookTimerMessage(recipeTitle: string, step: number): { title: string; body: string } {
  return { title: '⏰ C’est prêt !', body: `${recipeTitle} : le minuteur de l’étape ${step + 1} est terminé.` };
}
