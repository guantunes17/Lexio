export interface User {
  id: string;
  email: string;
  name: string;
  avatar_url: string | null;
  provider: string;
  is_admin: boolean;
  created_at: string;
}

export interface Workspace {
  id: string;
  name: string;
  description: string | null;
  user_id: string;
  document_count: number;
  conversation_count: number;
  created_at: string;
  updated_at: string;
}

export interface Document {
  id: string;
  workspace_id: string;
  filename: string;
  file_type: string;
  file_size: number;
  status: "uploading" | "processing" | "ready" | "failed";
  processing_error: string | null;
  chunk_count: number;
  was_vision_processed: boolean;
  created_at: string;
  updated_at: string;
}

export interface Citation {
  document_id: string;
  document_name: string;
  chunk_text: string;
  page_number: number | null;
}

export interface Message {
  id: string;
  conversation_id: string;
  role: "user" | "assistant";
  content: string;
  citations: Citation[] | null;
  tokens_input: number | null;
  tokens_output: number | null;
  created_at: string;
}

export interface Conversation {
  id: string;
  workspace_id: string;
  user_id: string;
  title: string;
  created_at: string;
  updated_at: string;
  messages?: Message[];
}

export interface Log {
  id: string;
  level: string;
  message: string;
  module: string;
  user_id: string | null;
  user_email: string | null;
  metadata: Record<string, unknown> | null;
  created_at: string;
}

export interface AdminMetrics {
  overview: {
    total_users: number;
    total_workspaces: number;
    total_documents: number;
    total_conversations: number;
    total_messages: number;
  };
  documents: {
    by_status: Record<string, number>;
    by_type: Record<string, number>;
    vision_processed_count: number;
    total_chunks: number;
  };
  usage_today: {
    chat_queries: number;
    documents_uploaded: number;
    documents_processed: number;
  };
  usage_7_days: {
    chat_queries_by_day: Array<{ date: string; count: number }>;
    documents_by_day: Array<{ date: string; count: number }>;
  };
  costs: {
    estimated_embedding_tokens: number;
    estimated_chat_tokens_input: number;
    estimated_chat_tokens_output: number;
    estimated_vision_pages: number;
    estimated_cost_usd: number;
  };
  errors: {
    last_24h: number;
    last_7_days: number;
    recent_errors: Array<{ message: string; module: string; created_at: string }>;
  };
}
