import { portfolioPreview } from "./preview-demo";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

function readEnv() {
  if (portfolioPreview) return { url: undefined, anonKey: undefined, serviceRoleKey: undefined };
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  return { url, anonKey, serviceRoleKey };
}

function isRealValue(value: string | undefined): value is string {
  return Boolean(value) && !/^(your[-_]|<|changeme)/i.test(value as string);
}

// True only when all three keys are filled in with real-looking values.
// Anything else (missing, empty, copied straight from .env.example) means demo mode.
export function isSupabaseConfigured(): boolean {
  const { url, anonKey, serviceRoleKey } = readEnv();
  if (!isRealValue(url) || !isRealValue(anonKey) || !isRealValue(serviceRoleKey)) return false;
  try {
    return /^https?:$/.test(new URL(url).protocol);
  } catch {
    return false;
  }
}

// Names the variables that are missing or still hold placeholder values.
export function supabaseEnvProblems(): string[] {
  const { url, anonKey, serviceRoleKey } = readEnv();
  const problems: string[] = [];
  if (!isRealValue(url)) problems.push("NEXT_PUBLIC_SUPABASE_URL missing");
  if (!isRealValue(anonKey)) problems.push("NEXT_PUBLIC_SUPABASE_ANON_KEY missing");
  if (!isRealValue(serviceRoleKey)) problems.push("SUPABASE_SERVICE_ROLE_KEY missing");
  if (problems.length === 0 && !isSupabaseConfigured()) problems.push("NEXT_PUBLIC_SUPABASE_URL is not a valid http(s) URL");
  return problems;
}

const clientOptions = {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
};

let adminClient: SupabaseClient | undefined;
let anonClient: SupabaseClient | undefined;

// Bypasses RLS. Server-only: never import this from a client component, and
// always check the caller is an admin before using it for admin work.
export function getServiceClient(): SupabaseClient {
  if (!adminClient) {
    const { url, serviceRoleKey } = readEnv();
    if (!isSupabaseConfigured()) throw new Error("Supabase is not configured");
    adminClient = createClient(url as string, serviceRoleKey as string, clientOptions);
  }
  return adminClient;
}

// Used only to check admin credentials. It holds no session between calls.
export function getAnonClient(): SupabaseClient {
  if (!anonClient) {
    const { url, anonKey } = readEnv();
    if (!isSupabaseConfigured()) throw new Error("Supabase is not configured");
    anonClient = createClient(url as string, anonKey as string, clientOptions);
  }
  return anonClient;
}
