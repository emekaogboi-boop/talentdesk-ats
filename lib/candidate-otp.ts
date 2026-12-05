import { createHmac, randomInt } from "node:crypto";
import { candidateSessionSecret, canPreviewOtp, ConfigError, hasOtpDelivery, otpDeliveryConfig } from "./config";

export const OTP_TTL_MINUTES = 10;
export const OTP_TTL_MS = OTP_TTL_MINUTES * 60 * 1000;

export function generateOtp(): string {
  return randomInt(0, 1_000_000).toString().padStart(6, "0");
}

// Keyed with the server secret, so a leaked table of hashes can't be brute forced offline
// (a 6-digit code has only a million possibilities).
export function hashOtp(email: string, code: string): string {
  return createHmac("sha256", candidateSessionSecret()).update(`otp:${email}:${code}`).digest("hex");
}

export function isOtpDeliveryAvailable(): boolean {
  return hasOtpDelivery() || canPreviewOtp();
}

const SUBJECT = "Your TalentDesk sign-in code";

function messageText(code: string): string {
  return `Your TalentDesk sign-in code is ${code}.\n\nIt expires in ${OTP_TTL_MINUTES} minutes and works once. If you didn't ask for it, you can ignore this email.`;
}

export async function deliverOtp(email: string, code: string): Promise<void> {
  const { webhookUrl, webhookSecret, smtp } = otpDeliveryConfig();

  if (webhookUrl) {
    const response = await fetch(webhookUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(webhookSecret ? { Authorization: `Bearer ${webhookSecret}` } : {}),
      },
      body: JSON.stringify({
        type: "candidate_sign_in_code",
        to: email,
        code,
        expires_in_minutes: OTP_TTL_MINUTES,
        subject: SUBJECT,
        text: messageText(code),
      }),
      signal: AbortSignal.timeout(8_000),
    });
    if (!response.ok) throw new Error(`OTP webhook responded with ${response.status}`);
    return;
  }

  if (smtp) {
    const { createTransport } = await import("nodemailer");
    const transport = smtp.url
      ? createTransport(smtp.url)
      : createTransport({
          host: smtp.host,
          port: smtp.port,
          secure: smtp.port === 465,
          auth: smtp.user ? { user: smtp.user, pass: smtp.pass } : undefined,
        });
    await transport.sendMail({ from: smtp.from, to: email, subject: SUBJECT, text: messageText(code) });
    return;
  }

  if (canPreviewOtp()) {
    console.info(`[talentdesk] LOCAL DEMO ONLY: sign-in code for ${email} is ${code}`);
    return;
  }

  throw new ConfigError("No candidate sign-in code delivery is configured (OTP_WEBHOOK_URL or SMTP_*).");
}
