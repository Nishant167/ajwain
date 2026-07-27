import { db } from '../db.js';

type SettingsRow = {
  focus_min: number;
  break_min: number;
  theme: string;
  ambient: string;
  chime: number;
  mood: string;
  board_name: string;
};

export type Mood = 'neutral' | 'calm' | 'focused' | 'bright' | 'gentle';

export type SettingsShape = {
  focusMin: number;
  breakMin: number;
  theme: 'light' | 'dark';
  ambient: 'off' | 'rain' | 'brown' | 'white';
  chime: boolean;
  mood: Mood;
  boardName: string;
};

function shape(row: SettingsRow): SettingsShape {
  return {
    focusMin: row.focus_min,
    breakMin: row.break_min,
    theme: row.theme as SettingsShape['theme'],
    ambient: row.ambient as SettingsShape['ambient'],
    chime: !!row.chime,
    mood: (row.mood as Mood) ?? 'neutral',
    boardName: row.board_name ?? 'My board',
  };
}

/**
 * Every user has exactly one settings row; create the default one on first
 * read. Pulled out of routes/settings.ts so lib/insights.ts (which wants the
 * user's focus-block length to personalise its heuristics) can read it too,
 * without a lib module reaching into a route module.
 */
export function readSettings(userId: string): SettingsShape {
  let row = db.prepare('SELECT * FROM settings WHERE user_id = ?').get(userId) as SettingsRow | undefined;
  if (!row) {
    db.prepare('INSERT INTO settings (user_id) VALUES (?)').run(userId);
    row = db.prepare('SELECT * FROM settings WHERE user_id = ?').get(userId) as SettingsRow;
  }
  return shape(row);
}
