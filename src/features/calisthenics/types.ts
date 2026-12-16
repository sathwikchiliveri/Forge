export type MovementType = 'push' | 'pull' | 'core' | 'legs' | 'static_skill' | 'dynamic_skill';
export type CalisthenicsTrainingType = 'repetitions' | 'timed_hold' | 'assisted_movement';
export type SkillTargetType = 'hold_seconds' | 'repetitions';
export type AssistanceLevel = 0 | 1 | 2 | 3;

export type CalisthenicsExercise = {
  id: string;
  name: string;
  category: string;
  target_muscles: string[];
  equipment_group: string;
  instructions: string;
  description: string;
  difficulty: 'beginner' | 'intermediate' | 'advanced';
  movement_type: MovementType;
  training_type: CalisthenicsTrainingType;
  prerequisites: string[];
};

export type Skill = { id: string; name: string; description: string; current_progression_id: string | null; current_progression_name: string | null; completed_progressions: number };
export type SkillProgression = {
  id: string; skill_id: string; skill_name: string; exercise_id: string | null; name: string; difficulty_order: number;
  target_type: SkillTargetType; target_value: number; max_assistance_level: AssistanceLevel; qualifying_sessions: number;
  prerequisites: string[]; status: 'current' | 'completed' | 'locked' | 'available'; qualifying_session_count: number;
};
export type SkillAttempt = {
  id: string; skill_session_id: string; progression_id: string; hold_seconds: number | null; repetitions: number | null;
  assistance_level: AssistanceLevel; notes: string; recorded_at: string; session_started_at: string;
};
export type SkillReadiness = { ready: boolean; qualifying_sessions: number; required_sessions: number; missing_prerequisites: string[] };
export type SkillDashboard = {
  skills: Skill[];
  weekly_sessions: number;
  recent_attempts: SkillAttempt[];
  personal_records: { progression_id: string; progression_name: string; skill_name: string; record_type: string; value: number; achieved_at: string }[];
};
