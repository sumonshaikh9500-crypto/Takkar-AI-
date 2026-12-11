export type PlanId = 'free' | 'pro' | 'premium' | 'unlimited';
export type UserRole = 'user' | 'admin';
export type AspectRatio = '9:16' | '16:9' | '1:1';
export type VideoStyle = 'realistic' | 'cinematic' | 'animation' | 'cartoon' | '3d';

export interface Profile {
  id: string;
  username: string | null;
  display_name: string | null;
  bio: string | null;
  avatar_url: string | null;
  role: UserRole;
  plan: PlanId;
  credits: number;
  created_at: string;
}

export interface Conversation {
  id: string;
  title: string;
  created_at: string;
  updated_at: string;
}

export interface Message {
  id: string;
  conversation_id: string;
  role: 'user' | 'assistant';
  content: string;
  attachment_url: string | null;
  created_at: string;
}

export interface GenerationJob {
  id: string;
  job_type: 'video' | 'image' | 'voice';
  mode: string | null;
  prompt: string;
  options: Record<string, unknown>;
  status: 'queued' | 'processing' | 'completed' | 'failed';
  progress: number;
  provider: string | null;
  result_url: string | null;
  error_message: string | null;
  created_at: string;
}

export interface VideoRow {
  id: string;
  user_id: string;
  title: string;
  description: string | null;
  video_url: string;
  thumbnail_url: string | null;
  aspect_ratio: AspectRatio;
  visibility: 'public' | 'private';
  duration_seconds: number | null;
  views: number;
  likes_count: number;
  comments_count: number;
  created_at: string;
  profiles?: {
    username: string | null;
    display_name: string | null;
    avatar_url: string | null;
  } | null;
}

export interface CommentRow {
  id: string;
  video_id: string;
  user_id: string;
  content: string;
  created_at: string;
  profiles?: {
    username: string | null;
    display_name: string | null;
    avatar_url: string | null;
  } | null;
}

export interface ReportRow {
  id: string;
  video_id: string;
  reporter_id: string;
  reason: string;
  status: 'open' | 'resolved' | 'dismissed';
  created_at: string;
  videos?: { title: string } | null;
  profiles?: { username: string | null } | null;
}

export interface SearchResult {
  title: string;
  snippet: string;
  url: string;
  thumbnail: string | null;
  source: string;
}
