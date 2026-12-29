import type { LanguageCode } from './languages';
export type FamilyMember = {
  id: string; name: string; relationship: string; native_language: LanguageCode;
  form_of_address: string; phone_number: string | null;
  open_topic_count?: number;
  last_voice_note?: { transcript: string | null; recorded_at: string; is_seed: boolean } | null;
};
export type DateExpression = {
  id: string; source_quote: string; candidate_dates: string[];
  resolved_date: string | null; status: "pending" | "confirmed" | "unresolved";
};
export type Message = {
  direction: 'outbound' | 'inbound'; reply_to_card_id: string | null; reply_to_message_id: string | null;
  id: string; family_member_id: string; revision: number;
  review_state: "processing" | "needs_review" | "generating_audio" | "ready" | "failed" | "deleting";
  transcript: string | null; target_text: string | null; back_translation: string | null;
  source_language: string; target_language: string; back_translation_language: string;
  recorded_at: string; recording_timezone: string; dates: DateExpression[];
  original_asset_id: string; translated_asset_id: string | null; is_seed: boolean;
  current_job_id: string | null;
};
export type Job = {
  id: string; message_id: string | null; kind: string;
  state: "queued" | "running" | "succeeded" | "failed";
  stage: string; attempt: number;
  error: { code: string; message: string; retryable: boolean; request_id: string } | null;
};

export type VoiceCard = { id: string; expires_at: string; revoked_at?: string | null; share_url?: string };
export type ChatItem = {
  id: string; kind: 'text' | 'photo'; direction: 'outbound' | 'inbound'; text: string;
  original_asset_id: string | null; recorded_at: string; is_seed: boolean;
};
export type Topic = {
  source_language?: string;
  id: string; title: string; question: string; source_quote: string; quote_translation: string;
  source_message_id: string; original_asset_id: string; recorded_at: string;
  revision: number; status: 'open' | 'closed'; close_reason?: string | null;
  date_status: 'pending' | 'confirmed' | 'unresolved' | 'undated'; resolved_date: string | null;
};
