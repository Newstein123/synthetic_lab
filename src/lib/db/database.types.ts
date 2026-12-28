
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "ai_usage": {
                  Row: {
                    "cost_usd": number,"created_at": string,"id": string,"input_tokens": number,"model": string,"output_tokens": number,"owner_id": string,"project_id": string | null,"purpose": string,"run_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "cost_usd"?: number,"created_at"?: string,"id"?: string,"input_tokens"?: number,"model": string,"output_tokens"?: number,"owner_id": string,"project_id"?: string | null,"purpose": string,"run_id"?: string | null
                  }
                  Update: {
                    "cost_usd"?: number,"created_at"?: string,"id"?: string,"input_tokens"?: number,"model"?: string,"output_tokens"?: number,"owner_id"?: string,"project_id"?: string | null,"purpose"?: string,"run_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "ai_usage_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ai_usage_run_id_fkey"
      columns: ["run_id"]
isOneToOne: false
      referencedRelation: "simulation_runs"
      referencedColumns: ["id"]
    }
                  ]
                },"browser_steps": {
                  Row: {
                    "action_type": string,"ai_confusion": string | null,"ai_thought": string | null,"created_at": string,"duration_ms": number,"error": string | null,"id": string,"outcome": string,"owner_id": string,"response_id": string,"run_id": string,"screenshot_path": string | null,"step_index": number,"target_description": string | null,"url_after": string | null,"url_before": string | null,"value": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "action_type": string,"ai_confusion"?: string | null,"ai_thought"?: string | null,"created_at"?: string,"duration_ms"?: number,"error"?: string | null,"id"?: string,"outcome": string,"owner_id": string,"response_id": string,"run_id": string,"screenshot_path"?: string | null,"step_index": number,"target_description"?: string | null,"url_after"?: string | null,"url_before"?: string | null,"value"?: string | null
                  }
                  Update: {
                    "action_type"?: string,"ai_confusion"?: string | null,"ai_thought"?: string | null,"created_at"?: string,"duration_ms"?: number,"error"?: string | null,"id"?: string,"outcome"?: string,"owner_id"?: string,"response_id"?: string,"run_id"?: string,"screenshot_path"?: string | null,"step_index"?: number,"target_description"?: string | null,"url_after"?: string | null,"url_before"?: string | null,"value"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "browser_steps_response_id_owner_id_fkey"
      columns: ["response_id","owner_id"]
isOneToOne: false
      referencedRelation: "simulation_responses"
      referencedColumns: ["id","owner_id"]
    },{
      foreignKeyName: "browser_steps_run_id_owner_id_fkey"
      columns: ["run_id","owner_id"]
isOneToOne: false
      referencedRelation: "simulation_runs"
      referencedColumns: ["id","owner_id"]
    }
                  ]
                },"decision_actions": {
                  Row: {
                    "created_at": string,"description": string,"finding_id": string | null,"id": string,"is_demo": boolean,"next_step": string,"owner_id": string,"priority": string,"project_id": string,"status": string,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"description"?: string,"finding_id"?: string | null,"id"?: string,"is_demo"?: boolean,"next_step"?: string,"owner_id"?: string,"priority"?: string,"project_id": string,"status"?: string,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"description"?: string,"finding_id"?: string | null,"id"?: string,"is_demo"?: boolean,"next_step"?: string,"owner_id"?: string,"priority"?: string,"project_id"?: string,"status"?: string,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "decision_actions_finding_id_owner_id_fkey"
      columns: ["finding_id","owner_id"]
isOneToOne: false
      referencedRelation: "research_findings"
      referencedColumns: ["id","owner_id"]
    },{
      foreignKeyName: "decision_actions_project_id_owner_id_fkey"
      columns: ["project_id","owner_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id","owner_id"]
    }
                  ]
                },"experiment_participants": {
                  Row: {
                    "created_at": string,"experiment_id": string,"id": string,"owner_id": string,"synthetic_user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"experiment_id": string,"id"?: string,"owner_id"?: string,"synthetic_user_id": string
                  }
                  Update: {
                    "created_at"?: string,"experiment_id"?: string,"id"?: string,"owner_id"?: string,"synthetic_user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "experiment_participants_experiment_id_owner_id_fkey"
      columns: ["experiment_id","owner_id"]
isOneToOne: false
      referencedRelation: "research_experiments"
      referencedColumns: ["id","owner_id"]
    },{
      foreignKeyName: "experiment_participants_synthetic_user_id_owner_id_fkey"
      columns: ["synthetic_user_id","owner_id"]
isOneToOne: false
      referencedRelation: "synthetic_users"
      referencedColumns: ["id","owner_id"]
    }
                  ]
                },"experiment_questions": {
                  Row: {
                    "created_at": string,"experiment_id": string,"id": string,"owner_id": string,"position": number,"success_criteria": string | null,"text": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"experiment_id": string,"id"?: string,"owner_id"?: string,"position": number,"success_criteria"?: string | null,"text": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"experiment_id"?: string,"id"?: string,"owner_id"?: string,"position"?: number,"success_criteria"?: string | null,"text"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "experiment_questions_experiment_id_owner_id_fkey"
      columns: ["experiment_id","owner_id"]
isOneToOne: false
      referencedRelation: "research_experiments"
      referencedColumns: ["id","owner_id"]
    }
                  ]
                },"experiment_stimuli": {
                  Row: {
                    "caption": string,"created_at": string,"experiment_id": string,"id": string,"mime_type": string,"owner_id": string,"position": number,"size_bytes": number,"storage_path": string
                  }
                  ComputedFields: never
                  Insert: {
                    "caption": string,"created_at"?: string,"experiment_id": string,"id"?: string,"mime_type": string,"owner_id"?: string,"position"?: number,"size_bytes": number,"storage_path": string
                  }
                  Update: {
                    "caption"?: string,"created_at"?: string,"experiment_id"?: string,"id"?: string,"mime_type"?: string,"owner_id"?: string,"position"?: number,"size_bytes"?: number,"storage_path"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "experiment_stimuli_experiment_id_owner_id_fkey"
      columns: ["experiment_id","owner_id"]
isOneToOne: false
      referencedRelation: "research_experiments"
      referencedColumns: ["id","owner_id"]
    }
                  ]
                },"flow_runs": {
                  Row: {
                    "created_at": string,"current_position": number,"error": string | null,"finished_at": string | null,"flow_id": string,"id": string,"owner_id": string,"project_id": string,"run_number": number,"status": string,"steps": NonNullable<Json>,"stop_on_failure": boolean,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"current_position"?: number,"error"?: string | null,"finished_at"?: string | null,"flow_id": string,"id"?: string,"owner_id"?: string,"project_id": string,"run_number": number,"status"?: string,"steps": NonNullable<Json>,"stop_on_failure": boolean,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"current_position"?: number,"error"?: string | null,"finished_at"?: string | null,"flow_id"?: string,"id"?: string,"owner_id"?: string,"project_id"?: string,"run_number"?: number,"status"?: string,"steps"?: NonNullable<Json>,"stop_on_failure"?: boolean,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "flow_runs_flow_id_owner_id_fkey"
      columns: ["flow_id","owner_id"]
isOneToOne: false
      referencedRelation: "flows"
      referencedColumns: ["id","owner_id"]
    }
                  ]
                },"flow_steps": {
                  Row: {
                    "created_at": string,"experiment_id": string,"flow_id": string,"id": string,"owner_id": string,"position": number,"project_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"experiment_id": string,"flow_id": string,"id"?: string,"owner_id"?: string,"position": number,"project_id": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"experiment_id"?: string,"flow_id"?: string,"id"?: string,"owner_id"?: string,"position"?: number,"project_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "flow_steps_experiment_id_project_id_fkey"
      columns: ["experiment_id","project_id"]
isOneToOne: false
      referencedRelation: "research_experiments"
      referencedColumns: ["id","project_id"]
    },{
      foreignKeyName: "flow_steps_flow_id_project_id_fkey"
      columns: ["flow_id","project_id"]
isOneToOne: false
      referencedRelation: "flows"
      referencedColumns: ["id","project_id"]
    }
                  ]
                },"flows": {
                  Row: {
                    "created_at": string,"id": string,"name": string,"owner_id": string,"project_id": string,"stop_on_failure": boolean,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"name": string,"owner_id"?: string,"project_id": string,"stop_on_failure"?: boolean,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"name"?: string,"owner_id"?: string,"project_id"?: string,"stop_on_failure"?: boolean,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "flows_project_id_owner_id_fkey"
      columns: ["project_id","owner_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id","owner_id"]
    }
                  ]
                },"link_checks": {
                  Row: {
                    "broken_count": number,"cancel_requested": boolean,"check_number": number,"claimed_by": string | null,"created_at": string,"error": string | null,"finished_at": string | null,"heartbeat_at": string | null,"id": string,"links_checked": number,"login_label": string | null,"max_pages": number,"owner_id": string,"pages_checked": number,"project_id": string,"results": Json | null,"session_id": string | null,"start_url": string,"started_at": string | null,"status": string,"stop_reason": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "broken_count"?: number,"cancel_requested"?: boolean,"check_number": number,"claimed_by"?: string | null,"created_at"?: string,"error"?: string | null,"finished_at"?: string | null,"heartbeat_at"?: string | null,"id"?: string,"links_checked"?: number,"login_label"?: string | null,"max_pages"?: number,"owner_id"?: string,"pages_checked"?: number,"project_id": string,"results"?: Json | null,"session_id"?: string | null,"start_url": string,"started_at"?: string | null,"status"?: string,"stop_reason"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "broken_count"?: number,"cancel_requested"?: boolean,"check_number"?: number,"claimed_by"?: string | null,"created_at"?: string,"error"?: string | null,"finished_at"?: string | null,"heartbeat_at"?: string | null,"id"?: string,"links_checked"?: number,"login_label"?: string | null,"max_pages"?: number,"owner_id"?: string,"pages_checked"?: number,"project_id"?: string,"results"?: Json | null,"session_id"?: string | null,"start_url"?: string,"started_at"?: string | null,"status"?: string,"stop_reason"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "link_checks_project_id_owner_id_fkey"
      columns: ["project_id","owner_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id","owner_id"]
    },{
      foreignKeyName: "link_checks_session_id_project_id_fkey"
      columns: ["session_id","project_id"]
isOneToOne: false
      referencedRelation: "test_sessions"
      referencedColumns: ["id","project_id"]
    }
                  ]
                },"persona_snapshots": {
                  Row: {
                    "created_at": string,"id": string,"owner_id": string,"profile": NonNullable<Json>,"synthetic_user_id": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"owner_id"?: string,"profile": NonNullable<Json>,"synthetic_user_id"?: string | null,"version": number
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"owner_id"?: string,"profile"?: NonNullable<Json>,"synthetic_user_id"?: string | null,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "persona_snapshots_synthetic_user_id_owner_id_fkey"
      columns: ["synthetic_user_id","owner_id"]
isOneToOne: false
      referencedRelation: "synthetic_users"
      referencedColumns: ["id","owner_id"]
    }
                  ]
                },"projects": {
                  Row: {
                    "created_at": string,"description": string,"id": string,"industry": string,"is_demo": boolean,"name": string,"owner_id": string,"problem_statement": string,"product_stage": string,"research_language": string,"research_objectives": (string)[],"status": string,"target_audience": string,"target_market": string,"test_access_token": string | null,"test_allowed_domains": (string)[],"test_authorization_note": string,"test_authorized_at": string | null,"test_auto_approve": boolean,"test_url": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"description"?: string,"id"?: string,"industry"?: string,"is_demo"?: boolean,"name": string,"owner_id"?: string,"problem_statement"?: string,"product_stage"?: string,"research_language"?: string,"research_objectives"?: (string)[],"status"?: string,"target_audience"?: string,"target_market"?: string,"test_access_token"?: string | null,"test_allowed_domains"?: (string)[],"test_authorization_note"?: string,"test_authorized_at"?: string | null,"test_auto_approve"?: boolean,"test_url"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"description"?: string,"id"?: string,"industry"?: string,"is_demo"?: boolean,"name"?: string,"owner_id"?: string,"problem_statement"?: string,"product_stage"?: string,"research_language"?: string,"research_objectives"?: (string)[],"status"?: string,"target_audience"?: string,"target_market"?: string,"test_access_token"?: string | null,"test_allowed_domains"?: (string)[],"test_authorization_note"?: string,"test_authorized_at"?: string | null,"test_auto_approve"?: boolean,"test_url"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"rate_limits": {
                  Row: {
                    "hits": number,"key": string,"window_start": string
                  }
                  ComputedFields: never
                  Insert: {
                    "hits": number,"key": string,"window_start": string
                  }
                  Update: {
                    "hits"?: number,"key"?: string,"window_start"?: string
                  }
                  Relationships: [
                    
                  ]
                },"research_experiments": {
                  Row: {
                    "additional_context": string,"created_at": string,"evaluation_criteria": (string)[],"hypothesis": string,"id": string,"is_demo": boolean,"max_steps_per_task": number,"name": string,"objective": string,"owner_id": string,"project_id": string,"status": string,"test_session_id": string | null,"type": string,"updated_at": string,"use_test_session": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "additional_context"?: string,"created_at"?: string,"evaluation_criteria"?: (string)[],"hypothesis"?: string,"id"?: string,"is_demo"?: boolean,"max_steps_per_task"?: number,"name": string,"objective"?: string,"owner_id"?: string,"project_id": string,"status"?: string,"test_session_id"?: string | null,"type": string,"updated_at"?: string,"use_test_session"?: boolean
                  }
                  Update: {
                    "additional_context"?: string,"created_at"?: string,"evaluation_criteria"?: (string)[],"hypothesis"?: string,"id"?: string,"is_demo"?: boolean,"max_steps_per_task"?: number,"name"?: string,"objective"?: string,"owner_id"?: string,"project_id"?: string,"status"?: string,"test_session_id"?: string | null,"type"?: string,"updated_at"?: string,"use_test_session"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "research_experiments_project_id_owner_id_fkey"
      columns: ["project_id","owner_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id","owner_id"]
    },{
      foreignKeyName: "research_experiments_test_session_fkey"
      columns: ["test_session_id","project_id"]
isOneToOne: false
      referencedRelation: "test_sessions"
      referencedColumns: ["id","project_id"]
    }
                  ]
                },"research_findings": {
                  Row: {
                    "created_at": string,"evidence_response_ids": (string)[],"id": string,"importance": string,"interpretation": string | null,"model": string | null,"observation": string,"owner_id": string,"persona_snapshot_ids": (string)[],"position": number,"project_id": string,"prompt_version": string | null,"recommendation": string | null,"run_id": string,"source": string,"title": string,"type": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"evidence_response_ids"?: (string)[],"id"?: string,"importance"?: string,"interpretation"?: string | null,"model"?: string | null,"observation": string,"owner_id"?: string,"persona_snapshot_ids"?: (string)[],"position"?: number,"project_id": string,"prompt_version"?: string | null,"recommendation"?: string | null,"run_id": string,"source": string,"title": string,"type": string
                  }
                  Update: {
                    "created_at"?: string,"evidence_response_ids"?: (string)[],"id"?: string,"importance"?: string,"interpretation"?: string | null,"model"?: string | null,"observation"?: string,"owner_id"?: string,"persona_snapshot_ids"?: (string)[],"position"?: number,"project_id"?: string,"prompt_version"?: string | null,"recommendation"?: string | null,"run_id"?: string,"source"?: string,"title"?: string,"type"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "research_findings_project_id_owner_id_fkey"
      columns: ["project_id","owner_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id","owner_id"]
    },{
      foreignKeyName: "research_findings_run_id_owner_id_fkey"
      columns: ["run_id","owner_id"]
isOneToOne: false
      referencedRelation: "simulation_runs"
      referencedColumns: ["id","owner_id"]
    }
                  ]
                },"research_reports": {
                  Row: {
                    "created_at": string,"generated_by": string,"id": string,"is_demo": boolean,"limitations": NonNullable<Json>,"model": string | null,"owner_id": string,"project_id": string,"prompt_version": string | null,"run_id": string,"sections": NonNullable<Json>,"title": string,"updated_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"generated_by": string,"id"?: string,"is_demo"?: boolean,"limitations": NonNullable<Json>,"model"?: string | null,"owner_id"?: string,"project_id": string,"prompt_version"?: string | null,"run_id": string,"sections": NonNullable<Json>,"title": string,"updated_at"?: string,"version"?: number
                  }
                  Update: {
                    "created_at"?: string,"generated_by"?: string,"id"?: string,"is_demo"?: boolean,"limitations"?: NonNullable<Json>,"model"?: string | null,"owner_id"?: string,"project_id"?: string,"prompt_version"?: string | null,"run_id"?: string,"sections"?: NonNullable<Json>,"title"?: string,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "research_reports_project_id_owner_id_fkey"
      columns: ["project_id","owner_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id","owner_id"]
    },{
      foreignKeyName: "research_reports_run_id_owner_id_fkey"
      columns: ["run_id","owner_id"]
isOneToOne: false
      referencedRelation: "simulation_runs"
      referencedColumns: ["id","owner_id"]
    }
                  ]
                },"simulation_responses": {
                  Row: {
                    "approval_decision": string | null,"attempts": number,"claimed_at": string | null,"completed_at": string | null,"concerns": (string)[],"created_at": string,"duration_ms": number | null,"error": string | null,"flags": NonNullable<Json>,"id": string,"live_screenshot_path": string | null,"missing_information": string | null,"model": string | null,"owner_id": string,"pending_approval": Json | null,"persona_snapshot_id": string,"prompt_version": string | null,"question_id": string | null,"question_position": number,"raw_output": Json | null,"reasoning": string | null,"relevant_traits": (string)[],"response": string | null,"run_id": string,"self_reported_confidence": string | null,"sentiment": string | null,"status": string,"steps_taken": number,"stimulus_refs": (string)[],"synthetic_user_id": string | null,"task_outcome": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "approval_decision"?: string | null,"attempts"?: number,"claimed_at"?: string | null,"completed_at"?: string | null,"concerns"?: (string)[],"created_at"?: string,"duration_ms"?: number | null,"error"?: string | null,"flags"?: NonNullable<Json>,"id"?: string,"live_screenshot_path"?: string | null,"missing_information"?: string | null,"model"?: string | null,"owner_id"?: string,"pending_approval"?: Json | null,"persona_snapshot_id": string,"prompt_version"?: string | null,"question_id"?: string | null,"question_position": number,"raw_output"?: Json | null,"reasoning"?: string | null,"relevant_traits"?: (string)[],"response"?: string | null,"run_id": string,"self_reported_confidence"?: string | null,"sentiment"?: string | null,"status"?: string,"steps_taken"?: number,"stimulus_refs"?: (string)[],"synthetic_user_id"?: string | null,"task_outcome"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "approval_decision"?: string | null,"attempts"?: number,"claimed_at"?: string | null,"completed_at"?: string | null,"concerns"?: (string)[],"created_at"?: string,"duration_ms"?: number | null,"error"?: string | null,"flags"?: NonNullable<Json>,"id"?: string,"live_screenshot_path"?: string | null,"missing_information"?: string | null,"model"?: string | null,"owner_id"?: string,"pending_approval"?: Json | null,"persona_snapshot_id"?: string,"prompt_version"?: string | null,"question_id"?: string | null,"question_position"?: number,"raw_output"?: Json | null,"reasoning"?: string | null,"relevant_traits"?: (string)[],"response"?: string | null,"run_id"?: string,"self_reported_confidence"?: string | null,"sentiment"?: string | null,"status"?: string,"steps_taken"?: number,"stimulus_refs"?: (string)[],"synthetic_user_id"?: string | null,"task_outcome"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "simulation_responses_persona_snapshot_id_owner_id_fkey"
      columns: ["persona_snapshot_id","owner_id"]
isOneToOne: false
      referencedRelation: "persona_snapshots"
      referencedColumns: ["id","owner_id"]
    },{
      foreignKeyName: "simulation_responses_question_id_owner_id_fkey"
      columns: ["question_id","owner_id"]
isOneToOne: false
      referencedRelation: "experiment_questions"
      referencedColumns: ["id","owner_id"]
    },{
      foreignKeyName: "simulation_responses_run_id_owner_id_fkey"
      columns: ["run_id","owner_id"]
isOneToOne: false
      referencedRelation: "simulation_runs"
      referencedColumns: ["id","owner_id"]
    },{
      foreignKeyName: "simulation_responses_synthetic_user_id_owner_id_fkey"
      columns: ["synthetic_user_id","owner_id"]
isOneToOne: false
      referencedRelation: "synthetic_users"
      referencedColumns: ["id","owner_id"]
    }
                  ]
                },"simulation_runs": {
                  Row: {
                    "analysis_error": string | null,"analysis_status": string,"cancel_requested": boolean,"claimed_by": string | null,"created_at": string,"error": string | null,"experiment_config": NonNullable<Json>,"experiment_id": string,"finished_at": string | null,"flow_position": number | null,"flow_run_id": string | null,"heartbeat_at": string | null,"id": string,"is_demo": boolean,"model": string,"owner_id": string,"progress_done": number,"progress_failed": number,"progress_total": number,"project_id": string,"prompt_versions": NonNullable<Json>,"provider": string,"run_number": number,"runner": string,"started_at": string | null,"status": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "analysis_error"?: string | null,"analysis_status"?: string,"cancel_requested"?: boolean,"claimed_by"?: string | null,"created_at"?: string,"error"?: string | null,"experiment_config": NonNullable<Json>,"experiment_id": string,"finished_at"?: string | null,"flow_position"?: number | null,"flow_run_id"?: string | null,"heartbeat_at"?: string | null,"id"?: string,"is_demo"?: boolean,"model": string,"owner_id"?: string,"progress_done"?: number,"progress_failed"?: number,"progress_total"?: number,"project_id": string,"prompt_versions"?: NonNullable<Json>,"provider": string,"run_number": number,"runner"?: string,"started_at"?: string | null,"status"?: string,"updated_at"?: string
                  }
                  Update: {
                    "analysis_error"?: string | null,"analysis_status"?: string,"cancel_requested"?: boolean,"claimed_by"?: string | null,"created_at"?: string,"error"?: string | null,"experiment_config"?: NonNullable<Json>,"experiment_id"?: string,"finished_at"?: string | null,"flow_position"?: number | null,"flow_run_id"?: string | null,"heartbeat_at"?: string | null,"id"?: string,"is_demo"?: boolean,"model"?: string,"owner_id"?: string,"progress_done"?: number,"progress_failed"?: number,"progress_total"?: number,"project_id"?: string,"prompt_versions"?: NonNullable<Json>,"provider"?: string,"run_number"?: number,"runner"?: string,"started_at"?: string | null,"status"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "simulation_runs_experiment_id_owner_id_fkey"
      columns: ["experiment_id","owner_id"]
isOneToOne: false
      referencedRelation: "research_experiments"
      referencedColumns: ["id","owner_id"]
    },{
      foreignKeyName: "simulation_runs_flow_run_fkey"
      columns: ["flow_run_id","owner_id"]
isOneToOne: false
      referencedRelation: "flow_runs"
      referencedColumns: ["id","owner_id"]
    },{
      foreignKeyName: "simulation_runs_project_id_owner_id_fkey"
      columns: ["project_id","owner_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id","owner_id"]
    }
                  ]
                },"synthetic_users": {
                  Row: {
                    "age_range": string | null,"background": string,"behavioral_traits": (string)[],"budget_sensitivity": string,"created_at": string,"decision_factors": (string)[],"experience_level": string,"goals": (string)[],"id": string,"is_demo": boolean,"motivations": (string)[],"name": string,"occupation": string,"owner_id": string,"pain_points": (string)[],"preferences": (string)[],"project_id": string,"source": string,"technical_knowledge": string,"updated_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "age_range"?: string | null,"background"?: string,"behavioral_traits"?: (string)[],"budget_sensitivity": string,"created_at"?: string,"decision_factors"?: (string)[],"experience_level": string,"goals"?: (string)[],"id"?: string,"is_demo"?: boolean,"motivations"?: (string)[],"name": string,"occupation"?: string,"owner_id"?: string,"pain_points"?: (string)[],"preferences"?: (string)[],"project_id": string,"source": string,"technical_knowledge": string,"updated_at"?: string,"version"?: number
                  }
                  Update: {
                    "age_range"?: string | null,"background"?: string,"behavioral_traits"?: (string)[],"budget_sensitivity"?: string,"created_at"?: string,"decision_factors"?: (string)[],"experience_level"?: string,"goals"?: (string)[],"id"?: string,"is_demo"?: boolean,"motivations"?: (string)[],"name"?: string,"occupation"?: string,"owner_id"?: string,"pain_points"?: (string)[],"preferences"?: (string)[],"project_id"?: string,"source"?: string,"technical_knowledge"?: string,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "synthetic_users_project_id_owner_id_fkey"
      columns: ["project_id","owner_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id","owner_id"]
    }
                  ]
                },"test_session_inputs": {
                  Row: {
                    "created_at": string,"dy": number | null,"id": number,"key": string | null,"kind": string,"owner_id": string,"payload": string | null,"session_id": string,"x": number | null,"y": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"dy"?: number | null,"id"?: never,"key"?: string | null,"kind": string,"owner_id"?: string,"payload"?: string | null,"session_id": string,"x"?: number | null,"y"?: number | null
                  }
                  Update: {
                    "created_at"?: string,"dy"?: number | null,"id"?: never,"key"?: string | null,"kind"?: string,"owner_id"?: string,"payload"?: string | null,"session_id"?: string,"x"?: number | null,"y"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "test_session_inputs_session_id_fkey"
      columns: ["session_id"]
isOneToOne: false
      referencedRelation: "test_sessions"
      referencedColumns: ["id"]
    }
                  ]
                },"test_sessions": {
                  Row: {
                    "check_frame": string | null,"check_note": string | null,"check_requested_at": string | null,"check_status": string | null,"check_url": string | null,"checked_at": string | null,"claimed_by": string | null,"cookie_count": number,"created_at": string,"domains": (string)[],"encrypted_state": string | null,"error": string | null,"expires_at": string | null,"frame_seq": number,"heartbeat_at": string | null,"id": string,"label": string,"live_frame": string | null,"live_url": string | null,"owner_id": string,"project_id": string,"recorded_at": string | null,"source": string,"status": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "check_frame"?: string | null,"check_note"?: string | null,"check_requested_at"?: string | null,"check_status"?: string | null,"check_url"?: string | null,"checked_at"?: string | null,"claimed_by"?: string | null,"cookie_count"?: number,"created_at"?: string,"domains"?: (string)[],"encrypted_state"?: string | null,"error"?: string | null,"expires_at"?: string | null,"frame_seq"?: number,"heartbeat_at"?: string | null,"id"?: string,"label"?: string,"live_frame"?: string | null,"live_url"?: string | null,"owner_id"?: string,"project_id": string,"recorded_at"?: string | null,"source": string,"status"?: string,"updated_at"?: string
                  }
                  Update: {
                    "check_frame"?: string | null,"check_note"?: string | null,"check_requested_at"?: string | null,"check_status"?: string | null,"check_url"?: string | null,"checked_at"?: string | null,"claimed_by"?: string | null,"cookie_count"?: number,"created_at"?: string,"domains"?: (string)[],"encrypted_state"?: string | null,"error"?: string | null,"expires_at"?: string | null,"frame_seq"?: number,"heartbeat_at"?: string | null,"id"?: string,"label"?: string,"live_frame"?: string | null,"live_url"?: string | null,"owner_id"?: string,"project_id"?: string,"recorded_at"?: string | null,"source"?: string,"status"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "test_sessions_project_id_owner_id_fkey"
      columns: ["project_id","owner_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id","owner_id"]
    }
                  ]
                },"users": {
                  Row: {
                    "created_at": string,"display_name": string,"email": string,"id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"display_name"?: string,"email": string,"id": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"display_name"?: string,"email"?: string,"id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"worker_heartbeats": {
                  Row: {
                    "busy": boolean,"last_seen_at": string,"login_recording": boolean,"started_at": string,"version": string,"worker_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "busy"?: boolean,"last_seen_at"?: string,"login_recording"?: boolean,"started_at"?: string,"version"?: string,"worker_id": string
                  }
                  Update: {
                    "busy"?: boolean,"last_seen_at"?: string,"login_recording"?: boolean,"started_at"?: string,"version"?: string,"worker_id"?: string
                  }
                  Relationships: [
                    
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "ai_usage_summary":
{ Args: { "for_run"?: string,"since"?: string }; Returns: {
              "calls": number,"cost_usd": number,"input_tokens": number,"output_tokens": number
            }[]
                           },
"claim_browser_run":
{ Args: { "stale_after"?: string,"worker_id": string }; Returns: {
              "analysis_error": string | null,
"analysis_status": string,
"cancel_requested": boolean,
"claimed_by": string | null,
"created_at": string,
"error": string | null,
"experiment_config": NonNullable<Json>,
"experiment_id": string,
"finished_at": string | null,
"flow_position": number | null,
"flow_run_id": string | null,
"heartbeat_at": string | null,
"id": string,
"is_demo": boolean,
"model": string,
"owner_id": string,
"progress_done": number,
"progress_failed": number,
"progress_total": number,
"project_id": string,
"prompt_versions": NonNullable<Json>,
"provider": string,
"run_number": number,
"runner": string,
"started_at": string | null,
"status": string,
"updated_at": string
            }[]
                          SetofOptions: {
        from: "*"
        to: "simulation_runs"
        isOneToOne: false
        isSetofReturn: true
      } },
"claim_link_check":
{ Args: { "stale_after"?: string,"worker_id": string }; Returns: {
              "broken_count": number,
"cancel_requested": boolean,
"check_number": number,
"claimed_by": string | null,
"created_at": string,
"error": string | null,
"finished_at": string | null,
"heartbeat_at": string | null,
"id": string,
"links_checked": number,
"login_label": string | null,
"max_pages": number,
"owner_id": string,
"pages_checked": number,
"project_id": string,
"results": Json | null,
"session_id": string | null,
"start_url": string,
"started_at": string | null,
"status": string,
"stop_reason": string | null,
"updated_at": string
            }[]
                          SetofOptions: {
        from: "*"
        to: "link_checks"
        isOneToOne: false
        isSetofReturn: true
      } },
"claim_login_check":
{ Args: { "worker_id": string }; Returns: {
              "check_frame": string | null,
"check_note": string | null,
"check_requested_at": string | null,
"check_status": string | null,
"check_url": string | null,
"checked_at": string | null,
"claimed_by": string | null,
"cookie_count": number,
"created_at": string,
"domains": (string)[],
"encrypted_state": string | null,
"error": string | null,
"expires_at": string | null,
"frame_seq": number,
"heartbeat_at": string | null,
"id": string,
"label": string,
"live_frame": string | null,
"live_url": string | null,
"owner_id": string,
"project_id": string,
"recorded_at": string | null,
"source": string,
"status": string,
"updated_at": string
            }[]
                          SetofOptions: {
        from: "*"
        to: "test_sessions"
        isOneToOne: false
        isSetofReturn: true
      } },
"claim_login_recording":
{ Args: { "worker_id": string }; Returns: {
              "check_frame": string | null,
"check_note": string | null,
"check_requested_at": string | null,
"check_status": string | null,
"check_url": string | null,
"checked_at": string | null,
"claimed_by": string | null,
"cookie_count": number,
"created_at": string,
"domains": (string)[],
"encrypted_state": string | null,
"error": string | null,
"expires_at": string | null,
"frame_seq": number,
"heartbeat_at": string | null,
"id": string,
"label": string,
"live_frame": string | null,
"live_url": string | null,
"owner_id": string,
"project_id": string,
"recorded_at": string | null,
"source": string,
"status": string,
"updated_at": string
            }[]
                          SetofOptions: {
        from: "*"
        to: "test_sessions"
        isOneToOne: false
        isSetofReturn: true
      } },
"hit_rate_limit":
{ Args: { "bucket": string,"max_hits": number,"window_seconds": number }; Returns: {
              "allowed": boolean,"retry_after_seconds": number
            }[]
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            
          }
        }
} as const
