export type DocumentType =
  | "aadhar"
  | "passport"
  | "education_certificate"
  | "income_certificate"
  | "address_proof"
  | "other";

export interface DocumentPayload {
  doc_type: DocumentType;
  identifier: string;
  file_name?: string;
  issuing_authority?: string;
  content_b64?: string;
}

export interface CandidatePayload {
  full_name: string;
  email: string;
  phone: string;
  date_of_birth: string;
  institution: string;
  qualification_level: string;
  income: number;
  employment_status: "unemployed" | "employed" | "self-employed";
  currently_in_central_or_state_scheme: boolean;
  has_completed_nats_or_naps: boolean;
  undergoing_training_program: boolean;
  scheme_names: string[];
  documents: DocumentPayload[];
  skills_or_training?: string;
}

export interface DocumentResult {
  docType: DocumentType;
  identifier: string;
  status: string;
  notes: string[];
}

export interface VerificationSummary {
  eligible: boolean;
  risk_score: number;
  flags: string[];
  warnings: string[];
  document_results: DocumentResult[];
  reference_matches: Array<Record<string, unknown>>;
  checks_summary: Record<string, boolean>;
  generated_at: string;
  analysis_metrics: Record<string, string | number | null>;
  submitted_profile: Record<string, unknown>;
}

