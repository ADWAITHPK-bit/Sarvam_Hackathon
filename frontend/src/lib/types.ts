export type FamilyMember = {
  id: string; name: string; relationship: string; native_language: "hi-IN";
  form_of_address: string; phone_number: string | null;
};
export type DateExpression = {
  id: string; source_quote: string; candidate_dates: string[];
  resolved_date: string | null; status: "pending" | "confirmed" | "unresolved";
};
export type Message = {
  id: string; family_member_id: string; revision: number;
  review_state: "processing" | "needs_review" | "generating_audio" | "ready" | "failed" | "deleting";
  transcript: string | null; target_text: string | null; back_translation: string | null;
  source_language: string; target_language: string; back_translation_language: string;
  recorded_at: string; recording_timezone: string; dates: DateExpression[];
  original_asset_id: string; translated_asset_id: string | null; is_seed: boolean;
  current_job_id: string | null;
};
export type Job = {
  id: string; message_id: string; kind: string;
  state: "queued" | "running" | "succeeded" | "failed";
  stage: string; attempt: number;
  error: { code: string; message: string; retryable: boolean; request_id: string } | null;
};
