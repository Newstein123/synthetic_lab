// Row types mirror supabase/migrations/0001_init.sql (snake_case columns).

export type ID = string;
export type Timestamp = string; // ISO-8601

export type Severity = "critical" | "high" | "medium" | "low";
export type ExperienceLevel = "novice" | "intermediate" | "expert";
export type Level3 = "low" | "medium" | "high";

export interface UserRow {
  id: ID;
  email: string;
  name: string;
  created_at: Timestamp;
}

export interface ProjectRow {
  id: ID;
  owner_id: ID;
  name: string;
  description: string;
  status: "active" | "archived";
  is_demo: boolean;
  created_at: Timestamp;
  updated_at: Timestamp;
}

/** An authorized website connected to a project. */
export interface ApplicationRow {
  id: ID;
  project_id: ID;
  name: string;
  base_url: string;
  /** Hostnames the browser may navigate to (subdomains included). */
  allowed_domains: string[];
  authorization_confirmed: boolean;
  authorized_by: string;
  /** Free-text guidance for test accounts. Never real customer credentials. */
  test_account_notes: string;
  created_at: Timestamp;
  updated_at: Timestamp;
}

export type SyntheticUserSource = "ai_generated" | "manual" | "duplicated" | "demo";

export interface SyntheticUserRow {
  id: ID;
  project_id: ID | null;
  name: string;
  archetype: string;
  avatar_color: string;
  background: string;
  experience_level: ExperienceLevel;
  technical_knowledge: Level3;
  patience: Level3;
  goals: string[];
  motivations: string[];
  preferences: string[];
  behavioral_traits: string[];
  testing_objectives: string[];
  /** Persona-specific instructions injected into the browser planner prompt. */
  behavior_instructions: string;
  source: SyntheticUserSource;
  is_demo: boolean;
  created_at: Timestamp;
  updated_at: Timestamp;
}

export interface TestScenarioRow {
  id: ID;
  project_id: ID;
  application_id: ID | null;
  name: string;
  objective: string;
  max_steps_per_task: number;
  is_demo: boolean;
  created_at: Timestamp;
  updated_at: Timestamp;
}

export interface ScenarioSyntheticUserRow {
  id: ID;
  scenario_id: ID;
  synthetic_user_id: ID;
  created_at: Timestamp;
}

export interface TestTaskRow {
  id: ID;
  scenario_id: ID;
  position: number;
  title: string;
  instructions: string;
  success_criteria: string;
  created_at: Timestamp;
  updated_at: Timestamp;
}

export type RunStatus =
  | "queued"
  | "running"
  | "awaiting_approval"
  | "analyzing"
  | "completed"
  | "failed"
  | "stopped";

export type TaskOutcome = "completed" | "failed" | "not_started" | "stopped";

export interface RunMetrics {
  personas: number;
  tasks_total: number;
  tasks_completed: number;
  tasks_failed: number;
  success_rate: number; // 0..1
  total_actions: number;
  duration_ms: number;
}

export interface RunReport {
  executive_summary: string;
  strengths: string[];
  persona_comparison: { synthetic_user_id: ID; summary: string }[];
  generated_by: "ai" | "rules" | "demo";
  generated_at: Timestamp;
}

export interface TestRunRow {
  id: ID;
  project_id: ID;
  scenario_id: ID;
  status: RunStatus;
  /** "live" = real Playwright + Gemini execution. "demo" = seeded illustrative data. */
  mode: "live" | "demo";
  is_demo: boolean;
  model: string | null;
  started_at: Timestamp | null;
  finished_at: Timestamp | null;
  error: string | null;
  metrics: RunMetrics | null;
  report: RunReport | null;
  analysis_status: "pending" | "running" | "done" | "failed";
  created_at: Timestamp;
}

export interface TaskResult {
  task_id: ID;
  status: TaskOutcome;
  steps: number;
  /** Planner's claim when finishing + verifier verdict. */
  reason: string;
  verified_by: "ai_verifier" | "step_limit" | "error" | "stopped" | "demo" | null;
  started_at: Timestamp | null;
  finished_at: Timestamp | null;
}

export interface PendingApproval {
  action_id: ID;
  description: string;
  requested_at: Timestamp;
}

export interface BrowserSessionRow {
  id: ID;
  run_id: ID;
  synthetic_user_id: ID;
  status: "pending" | "running" | "awaiting_approval" | "completed" | "failed" | "stopped";
  current_task_id: ID | null;
  current_step: number;
  task_results: TaskResult[];
  pending_approval: PendingApproval | null;
  last_screenshot_id: ID | null;
  started_at: Timestamp | null;
  finished_at: Timestamp | null;
  error: string | null;
  created_at: Timestamp;
}

export type ActionType =
  | "navigate"
  | "click"
  | "fill"
  | "select"
  | "scroll"
  | "wait"
  | "screenshot"
  | "finish";

export type ActionOutcome =
  | "success"
  | "error"
  | "rejected" // failed validation, never executed
  | "blocked" // security policy
  | "denied" // human denied approval
  | "awaiting_approval";

export interface BrowserActionRow {
  id: ID;
  run_id: ID;
  session_id: ID;
  task_id: ID;
  step_index: number;
  action_type: ActionType;
  /** Element handle id from the observation (e.g. "e12"). */
  target_element_id: string | null;
  /** Human-readable target, captured from the DOM at execution time (observed). */
  target_description: string | null;
  value: string | null;
  url_before: string | null;
  url_after: string | null;
  /** Planner's reasoning (AI-generated). */
  ai_reasoning: string | null;
  /** Persona-voiced confusion note from the planner (AI-generated). */
  ai_confusion: string | null;
  outcome: ActionOutcome;
  error: string | null;
  duration_ms: number;
  screenshot_id: ID | null;
  created_at: Timestamp;
}

export interface ScreenshotRow {
  id: ID;
  run_id: ID;
  session_id: ID;
  task_id: ID | null;
  step_index: number;
  storage_path: string;
  page_url: string;
  page_title: string;
  width: number;
  height: number;
  created_at: Timestamp;
}

export interface FindingEvidence {
  /** Factual description of what was recorded. */
  observed: string;
  /** "recorded" = generated deterministically from the trace; "ai_summary" = written by AI from cited actions. */
  observed_source?: "recorded" | "ai_summary";
  action_ids: ID[];
  screenshot_ids: ID[];
  synthetic_user_ids: ID[];
  task_ids: ID[];
}

export interface FindingRow {
  id: ID;
  run_id: ID;
  project_id: ID;
  title: string;
  severity: Severity;
  category:
    | "task_failure"
    | "repeated_actions"
    | "navigation"
    | "confusing_element"
    | "error_handling"
    | "content"
    | "other";
  description: string;
  evidence: FindingEvidence;
  /** AI interpretation; null when the finding came only from deterministic rules. */
  ai_interpretation: string | null;
  source: "rule" | "ai" | "demo";
  created_at: Timestamp;
}

export interface RecommendationRow {
  id: ID;
  finding_id: ID;
  run_id: ID;
  title: string;
  description: string;
  effort: Level3;
  source: "rule" | "ai" | "demo";
  created_at: Timestamp;
}

export interface Tables {
  users: UserRow;
  projects: ProjectRow;
  applications: ApplicationRow;
  synthetic_users: SyntheticUserRow;
  test_scenarios: TestScenarioRow;
  scenario_synthetic_users: ScenarioSyntheticUserRow;
  test_tasks: TestTaskRow;
  test_runs: TestRunRow;
  browser_sessions: BrowserSessionRow;
  browser_actions: BrowserActionRow;
  screenshots: ScreenshotRow;
  findings: FindingRow;
  recommendations: RecommendationRow;
}

export type TableName = keyof Tables;
export const TABLE_NAMES: TableName[] = [
  "users",
  "projects",
  "applications",
  "synthetic_users",
  "test_scenarios",
  "scenario_synthetic_users",
  "test_tasks",
  "test_runs",
  "browser_sessions",
  "browser_actions",
  "screenshots",
  "findings",
  "recommendations",
];
