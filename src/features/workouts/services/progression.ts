import type { ExerciseProgress } from '../types';

export type SessionComparison = { weight_delta_kg: number; reps_delta: number; volume_delta_kg: number };

export function compareExerciseSessions(current: ExerciseProgress, previous: ExerciseProgress): SessionComparison {
  return {
    weight_delta_kg: Number((current.max_weight_kg - previous.max_weight_kg).toFixed(2)),
    reps_delta: current.max_reps - previous.max_reps,
    volume_delta_kg: Number((current.total_volume_kg - previous.total_volume_kg).toFixed(2)),
  };
}

export function remainingRestSeconds(remaining: number, startedAt: string | null, nowMilliseconds: number): number {
  if (!startedAt) return Math.max(0, Math.floor(remaining));
  const elapsed = Math.floor((nowMilliseconds - Date.parse(startedAt)) / 1000);
  return Math.max(0, Math.floor(remaining) - Math.max(0, elapsed));
}
