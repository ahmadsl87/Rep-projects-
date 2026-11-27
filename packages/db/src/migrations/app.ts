/**
 * App database (one per computer user): learning profile, lesson status and
 * exercise attempts. The built-in lesson and exercise catalog lives in
 * @ledgerlab/content (code, versioned with the app); instructor-authored
 * exercises and assignments are added here in a later migration (M12).
 */
import type { Migration } from '../migrate';

const V1 = /* sql */ `
CREATE TABLE profiles (
  id TEXT PRIMARY KEY,
  display_name TEXT NOT NULL CHECK (length(trim(display_name)) > 0),
  student_id TEXT,
  role TEXT NOT NULL DEFAULT 'student' CHECK (role IN ('student','instructor')),
  password_hash TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE lesson_status (
  profile_id TEXT NOT NULL REFERENCES profiles(id),
  lesson_id TEXT NOT NULL,
  module_id TEXT NOT NULL,
  first_viewed_at TEXT NOT NULL,
  completed_at TEXT,
  PRIMARY KEY (profile_id, lesson_id)
);

CREATE TABLE attempts (
  id TEXT PRIMARY KEY,
  profile_id TEXT NOT NULL REFERENCES profiles(id),
  exercise_id TEXT NOT NULL,
  module_id TEXT NOT NULL,
  stage TEXT NOT NULL CHECK (stage IN ('guided','case')),
  content_version INTEGER NOT NULL,
  seed INTEGER NOT NULL,
  response_json TEXT NOT NULL,
  score REAL NOT NULL,
  max_score REAL NOT NULL,
  hints_used INTEGER NOT NULL DEFAULT 0 CHECK (hints_used >= 0),
  started_at TEXT NOT NULL,
  submitted_at TEXT NOT NULL,
  CHECK (max_score > 0 AND score >= 0 AND score <= max_score)
);
CREATE INDEX ix_attempts_exercise ON attempts(profile_id, exercise_id);
CREATE INDEX ix_attempts_module ON attempts(profile_id, module_id);
`;

export const APP_MIGRATIONS: readonly Migration[] = [{ version: 1, name: 'learning progress', sql: V1 }];
