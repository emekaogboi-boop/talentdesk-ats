import { portfolioPreview } from "./preview-demo";
import { previewKeys } from "./preview-keys";
import { randomBytes } from "node:crypto";
import { isSupabaseConfigured, supabaseEnvProblems } from "./supabase";

export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ConfigError";
  }
}

declare global {
  var __talentdeskDevSecrets: Map<string, string> | undefined;
}

export const isProduction = () => process.env.NODE_ENV === "production";

// Production only runs on the in-memory demo data when someone opts in on purpose.
export const isDemoOptIn = () => portfolioPreview || process.env.TALENTDESK_DEMO_MODE?.trim().toLowerCase() === "true";

// True when requests will be served by the demo store (and so demo logins exist).
export function isDemoModeActive(): boolean {
  return !isSupabaseConfigured() && (!isProduction() || isDemoOptIn());
}

const PLACEHOLDER_RE = /^(your[-_]|<|changeme|change-me|secret$|password$)/i;

export function isStrongSecret(value: string | undefined): value is string {
  if (!value || value.length < 32 || PLACEHOLDER_RE.test(value)) return false;
  return new Set(value).size >= 8;
}

function envValue(name: string): string | undefined {
  if (portfolioPreview) return previewKeys[name];
  return process.env[name]?.trim() || undefined;
}

// Production refuses weak or missing secrets. Outside production a missing secret becomes a random
// per-process one (never a value from the source code), so local sessions reset on restart.
function secret(name: "AUTH_SECRET" | "CANDIDATE_SESSION_SECRET"): string {
  const configured = envValue(name);
  if (isProduction()) {
    if (!isStrongSecret(configured)) {
      throw new ConfigError(`${name} must be set to a random value of at least 32 characters in production.`);
    }
    return configured;
  }
  if (configured) return configured;
  const generated = (globalThis.__talentdeskDevSecrets ??= new Map<string, string>());
  if (!generated.has(name)) generated.set(name, randomBytes(32).toString("hex"));
  return generated.get(name) as string;
}

export const authSecret = () => secret("AUTH_SECRET");
export const candidateSessionSecret = () => secret("CANDIDATE_SESSION_SECRET");

export interface SmtpConfig {
  url?: string;
  host?: string;
  port: number;
  user?: string;
  pass?: string;
  from: string;
}

export interface OtpDeliveryConfig {
  webhookUrl?: string;
  webhookSecret?: string;
  smtp?: SmtpConfig;
}

function validWebhookUrl(value: string | undefined): value is string {
  if (!value) return false;
  try {
    const { protocol } = new URL(value);
    return protocol === "https:" || (protocol === "http:" && !isProduction());
  } catch {
    return false;
  }
}

export function smtpConfig(): SmtpConfig | undefined {
  const from = envValue("SMTP_FROM");
  const url = envValue("SMTP_URL");
  const host = envValue("SMTP_HOST");
  if (!from || !(url || host)) return undefined;
  return {
    url,
    host,
    port: Number(envValue("SMTP_PORT")) || 587,
    user: envValue("SMTP_USER"),
    pass: envValue("SMTP_PASS"),
    from,
  };
}

export function otpDeliveryConfig(): OtpDeliveryConfig {
  const webhookUrl = envValue("OTP_WEBHOOK_URL");
  return {
    webhookUrl: validWebhookUrl(webhookUrl) ? webhookUrl : undefined,
    webhookSecret: envValue("OTP_WEBHOOK_SECRET"),
    smtp: smtpConfig(),
  };
}

export function hasOtpDelivery(): boolean {
  const { webhookUrl, smtp } = otpDeliveryConfig();
  return Boolean(webhookUrl || smtp);
}

// Application notifications use their own webhook, and share the SMTP settings used for sign-in codes.
// Set NOTIFY_EMAIL=false to keep SMTP for sign-in codes only.
export function notificationConfig(): OtpDeliveryConfig {
  const webhookUrl = envValue("NOTIFY_WEBHOOK_URL");
  return {
    webhookUrl: validWebhookUrl(webhookUrl) ? webhookUrl : undefined,
    webhookSecret: envValue("NOTIFY_WEBHOOK_SECRET"),
    smtp: envValue("NOTIFY_EMAIL")?.toLowerCase() === "false" ? undefined : smtpConfig(),
  };
}

// Codes may be printed to the server console only for local, non-production demo runs.
export const canPreviewOtp = () => !isProduction() && isDemoModeActive();

let verified = false;

// Fails closed: in production, anything short of a complete, safe configuration is an error
// rather than a quiet fall back to demo data or built-in secrets.
export function assertRuntimeConfig(): void {
  if (verified || !isProduction()) return;

  const problems: string[] = [];
  const supabaseReady = isSupabaseConfigured();

  if (supabaseReady) {
    if (!isStrongSecret(envValue("CANDIDATE_SESSION_SECRET"))) {
      problems.push("CANDIDATE_SESSION_SECRET must be a random value of at least 32 characters.");
    }
    if (!hasOtpDelivery()) {
      problems.push(
        "Candidate sign-in codes need a delivery channel: set OTP_WEBHOOK_URL (https), or SMTP_FROM with SMTP_URL / SMTP_HOST.",
      );
    }
    if (envValue("OTP_WEBHOOK_URL") && !validWebhookUrl(envValue("OTP_WEBHOOK_URL"))) {
      problems.push("OTP_WEBHOOK_URL must be a valid https:// URL.");
    }
  } else if (isDemoOptIn()) {
    for (const name of ["AUTH_SECRET", "CANDIDATE_SESSION_SECRET"] as const) {
      if (!isStrongSecret(envValue(name))) {
        problems.push(`${name} must be a random value of at least 32 characters when TALENTDESK_DEMO_MODE=true.`);
      }
    }
  } else {
    problems.push(
      `Supabase is not configured (${supabaseEnvProblems().join("; ")}). ` +
        "Production will not fall back to demo data. Set the Supabase variables, or set TALENTDESK_DEMO_MODE=true " +
        "together with AUTH_SECRET and CANDIDATE_SESSION_SECRET to run the demo on purpose.",
    );
  }

  if (envValue("NOTIFY_WEBHOOK_URL") && !validWebhookUrl(envValue("NOTIFY_WEBHOOK_URL"))) {
    problems.push("NOTIFY_WEBHOOK_URL must be a valid https:// URL.");
  }

  if (problems.length > 0) {
    throw new ConfigError(`[talentdesk] Invalid production configuration:\n - ${problems.join("\n - ")}`);
  }
  verified = true;
}
