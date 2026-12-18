import { createClient, SupabaseClient } from "@supabase/supabase-js";

export interface AdminArticle {
  id: string;
  title: string;
  body: string;
  category: string;
  tags?: string | null;
  image_url: string | null;
  video_url?: string | null;
  status: "draft" | "published";
  views?: number | null;
  readers?: number | null;
  published_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface AdminDailyStat {
  day: string;
  views: number;
  readers: number;
  updated_at?: string;
}

export type AdminAdSlot = "top" | "mid" | "mid2" | "article" | "side" | "side2";

export interface AdminAd {
  slot: AdminAdSlot;
  active: boolean;
  image_url: string | null;
  title?: string;
  subtitle?: string;
  cta_text?: string;
  width: number | null;
  height: number | null;
  link: string;
  updated_at?: string;
}

export interface AdminSettings {
  id: string;
  ticker: string;
  trending: string;
  categories?: string;
  about: string;
  editor: string;
  address: string;
  email: string;
  phone: string;
  whatsapp?: string;
  facebook: string;
  ga_measurement_id?: string | null;
  ga_property_id?: string | null;
  site_url?: string | null;
  google_site_verification?: string | null;
  emergency_services?: string | null;
  ad_network_config?: string | null;
  updated_at?: string;
}

const metaEnv = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
const supabaseUrl = metaEnv?.VITE_SUPABASE_URL?.trim() || "";
const supabaseAnonKey = metaEnv?.VITE_SUPABASE_ANON_KEY?.trim() || "";

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
      },
    })
  : null;
