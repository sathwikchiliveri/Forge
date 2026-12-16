export const MUSCLE_GROUPS = ['Chest', 'Back', 'Shoulders', 'Biceps', 'Triceps', 'Legs', 'Core'] as const;
export type MuscleGroup = (typeof MUSCLE_GROUPS)[number];
export const EQUIPMENT_GROUPS = ['bodyweight', 'dumbbells', 'barbells', 'machines'] as const;
export type EquipmentGroup = (typeof EQUIPMENT_GROUPS)[number];
export type ExerciseTrainingType = 'repetitions' | 'timed_hold' | 'assisted_movement';
export type Exercise = {
  id: string; name: string; category: MuscleGroup; equipment: string | null; equipment_group: EquipmentGroup;
  target_muscles: string[]; instructions: string; is_builtin: boolean; training_type: ExerciseTrainingType;
};
export type ExerciseFilter = { query?: string; muscle?: MuscleGroup; equipment?: EquipmentGroup };
export type TemplateExerciseInput = { exercise_id: string; target_sets: number; target_reps: number; target_weight_kg: number | null; rest_seconds: number; target_hold_seconds?: number | null; target_assistance_level?: number };
export type TemplateExercise = TemplateExerciseInput & { id: string; sort_order: number; exercise: Exercise };
export type WorkoutTemplate = { id: string; name: string; description: string; created_at: string; updated_at: string; exercises: TemplateExercise[] };
export type WorkoutSet = { id: string; set_number: number; reps: number | null; weight_kg: number | null; hold_seconds: number | null; assistance_level: number; completed_at: string | null };
export type SessionExercise = { id: string; sort_order: number; target_sets: number; target_reps: number; target_weight_kg: number | null; target_hold_seconds: number | null; target_assistance_level: number; rest_seconds: number; exercise: Exercise; sets: WorkoutSet[] };
export type WorkoutSession = {
  id: string; template_id: string | null; name: string; status: 'active' | 'paused' | 'completed';
  started_at: string; resumed_at: string; paused_at: string | null; ended_at: string | null; elapsed_seconds: number;
  rest_duration_seconds: number; rest_started_at: string | null; rest_remaining_seconds: number; notes: string;
  exercises: SessionExercise[];
};
export type WorkoutHistoryItem = { id: string; name: string; started_at: string; ended_at: string; duration_seconds: number; exercise_count: number; completed_sets: number; total_volume_kg: number };
export type ExerciseProgress = { date: string; session_id: string; session_name: string; max_weight_kg: number; max_reps: number; total_volume_kg: number };
export type PersonalRecord = { exercise_id: string; exercise_name: string; record_type: 'max_weight' | 'max_reps'; value: number; achieved_at: string };
