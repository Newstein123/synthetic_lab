import type { Tables } from "./database.types";
import type { FindingType, ResearchLanguage } from "@/lib/domain";

export type ProjectRow = Tables<"projects">;
export type SyntheticUserRow = Tables<"synthetic_users">;
export type PersonaSnapshotRow = Tables<"persona_snapshots">;
export type ExperimentRow = Tables<"research_experiments">;
export type QuestionRow = Tables<"experiment_questions">;
export type ParticipantRow = Tables<"experiment_participants">;
export type RunRow = Tables<"simulation_runs">;
export type ResponseRow = Tables<"simulation_responses">;
export type BrowserStepRow = Tables<"browser_steps">;
export type FindingRow = Tables<"research_findings">;
export type ReportRow = Tables<"research_reports">;
export type DecisionRow = Tables<"decision_actions">;

export type RunStatus = "waiting" | "queued" | "running" | "analyzing" | "completed" | "failed" | "cancelled";
export const ACTIVE_RUN_STATUSES: RunStatus[] = ["queued", "running", "analyzing"];

export type ResponseFlag = { code: string; message: string };

/** Frozen copy of everything a run was configured with. Stored on simulation_runs.experiment_config. */
export interface ExperimentConfig {
  experiment: {
    id: string;
    name: string;
    type: string;
    objective: string;
    hypothesis: string;
    additional_context: string;
    evaluation_criteria: string[];
  };
  project: {
    name: string;
    description: string;
    industry: string;
    target_market: string;
    target_audience: string;
    problem_statement: string;
    product_stage: string;
    /** Absent on runs created before research languages existed (English). */
    research_language?: ResearchLanguage;
  };
  /** For usability tests, success_criteria is each task's completion condition. */
  questions: { id: string; position: number; text: string; success_criteria?: string | null }[];
  participants: { synthetic_user_id: string; snapshot_id: string; version: number; name: string }[];
  /** Screens shown to participants. Absent on runs created before stimuli existed. */
  stimuli?: { id: string; ref: string; caption: string; storage_path: string; mime_type: string }[];
  /** Usability tests only: the authorized website and step limit. */
  /** auto_approve: the owner pre-approved risky clicks on their test site for this run. */
  /** Demo runs copied from a recording of a real run: when, with which model, on which site. */
  recorded?: { date: string; model: string; site: string };
  target?: { url: string; allowed_domains: string[]; max_steps_per_task: number; use_session?: boolean; session_id?: string; auto_approve?: boolean };
}

export type FindingTypeValue = FindingType;
