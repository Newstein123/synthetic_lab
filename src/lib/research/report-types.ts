import type { ReportOutput } from "@/lib/ai/report-generator";
import type { UxIssue, UxUnfinishedAttempt } from "./ux-issues";

/** A narrative point whose claims cite finding ids (uuids). */
export interface ReportPoint {
  text: string;
  finding_ids: string[];
}

/** Stored in research_reports.sections. Deterministic sections are copied from the run's frozen config. */
export interface ReportSections {
  executive_summary: string;
  project_overview: {
    name: string;
    description: string;
    industry: string;
    target_market: string;
    target_audience: string;
    problem_statement: string;
    product_stage: string;
  };
  research_objectives: {
    experiment_name: string;
    experiment_type: string;
    objective: string;
    hypothesis: string;
    hypothesis_assessment: ReportOutput["hypothesis_assessment"];
    questions: string[];
    evaluation_criteria: string[];
    /** Screens shown to participants (images are resolved from the run's frozen config). */
    stimuli?: { ref: string; caption: string }[];
  };
  segments: {
    snapshot_id: string;
    name: string;
    occupation: string;
    version: number;
    experience_level: string;
    technical_knowledge: string;
    budget_sensitivity: string;
    key_motivation: string;
    key_pain_point: string;
  }[];
  key_findings: ReportPoint[];
  needs_and_pain_points: ReportPoint[];
  concept_evaluation: ReportPoint[];
  pricing_positioning: ReportPoint[];
  contradictions_and_risks: ReportPoint[];
  opportunities: ReportPoint[];
  recommended_actions: { title: string; description: string; priority: "high" | "medium" | "low"; finding_ids: string[] }[];
  validation_plan: { assumption: string; method: string; participants: string; success_signal: string; finding_ids: string[] }[];
  /** Usability tests only; absent on reports generated before issues were added. */
  ux_issues?: UxIssue[];
  /** Unfinished attempts no issue explains (usability tests only). */
  ux_unfinished?: UxUnfinishedAttempt[];
}

export interface ReportLimitations {
  participants: number;
  questions: number;
  responses_completed: number;
  responses_failed: number;
  responses_flagged: number;
  runs_of_experiment: number;
  single_perspective_findings: number;
  warnings: string[];
  disclaimer: string;
}

export const SYNTHETIC_DISCLAIMER =
  "These findings are based on AI-generated synthetic participants. They are hypotheses to explore, not verified customer evidence, market validation, statistical results or willingness to pay.";
