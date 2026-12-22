

export const RANK_CONFIG = {
  Fallen: { code: 'Fallen', name: 'The Fallen', minXp: -999999, maxXp: -1, minLvl: 0, maxLvl: 0, icon: '💀', color: '#EF4444' },
  I:      { code: 'I',      name: 'The Awakening', minXp: 0, maxXp: 4999, minLvl: 1, maxLvl: 10, icon: '🛡️', color: '#A7E8FF' },
  II:     { code: 'II',     name: 'The Discipline Rebuild', minXp: 5000, maxXp: 14449, minLvl: 11, maxLvl: 17, icon: '🗡️', color: '#7DD3FC' },
  III:    { code: 'III',    name: 'The Spark', minXp: 14450, maxXp: 33799, minLvl: 18, maxLvl: 26, icon: '◆', color: '#67E8F9' },
  IV:     { code: 'IV',     name: 'The Architect', minXp: 33800, maxXp: 72199, minLvl: 27, maxLvl: 38, icon: '⬡', color: '#A5B4FC' },
  V:      { code: 'V',      name: 'The King', minXp: 72200, maxXp: 145799, minLvl: 39, maxLvl: 54, icon: '✦', color: '#C4B5FD' },
  VI:     { code: 'VI',     name: 'The Empire', minXp: 145800, maxXp: 296449, minLvl: 55, maxLvl: 77, icon: '★', color: '#C7D2FE' },
  VII:    { code: 'VII',    name: 'The Legacy', minXp: 296450, maxXp: 490049, minLvl: 78, maxLvl: 99, icon: '♛', color: '#E0F2FE' },
  VIII:   { code: 'VIII',   name: 'Beyond', minXp: 490050, maxXp: 99999999, minLvl: 100, maxLvl: 999, icon: '∞', color: '#FFFFFF' }
};

export const XP_REWARDS = {
  task_complete: 10,
  habit_complete: 5,
  journal_full: 10,
  journal_partial: 10,
  goal_complete_main: 100,
  goal_complete_side: 50,
  goal_complete_weekly: 30,
  goal_complete_long_term: 200,
  brain_dump_capture: 2,
  streak_7_days: 50,
  streak_30_days: 200,
  streak_100_days: 500,
  daily_all_habits: 25,
  weekly_review: 5,
  FOCUS_HOUR: 60
};

export const DIFFICULTY_LEVELS = {
  NONE: { id: 'NONE', label: 'NONE', xp: 0, penalty: 0, color: 'var(--text-muted)' },
  EASY: { id: 'EASY', label: 'EASY', xp: 15, penalty: 0, color: 'var(--info)' },
  MEDIUM: { id: 'MEDIUM', label: 'MEDIUM', xp: 30, penalty: 10, color: 'var(--accent-primary)' },
  HARD: { id: 'HARD', label: 'HARD', xp: 60, penalty: 25, color: 'var(--warning)' },
  EXTREME: { id: 'EXTREME', label: 'EXTREME', xp: 120, penalty: 50, color: 'var(--danger)' }
};
