import { notificationConfig, type SmtpConfig } from "./config";
import { isCandidateVisibleChange, statusEventText } from "./candidate-portal";
import { INTERVIEW_FORMAT_LABELS } from "./types";
import type { ApplicationStatus, InterviewDetails } from "./types";

export interface NotificationApplication {
  id: string;
  candidate_name: string;
  candidate_email: string;
  job_title: string;
}

// One event per recruiter or candidate action. Add a new member here, then teach buildMessages how
// to word it; the channels below need no changes.
export type NotificationEvent =
  | { type: "application_received"; application: NotificationApplication }
  | {
      type: "interview_scheduled";
      application: NotificationApplication;
      from_status: ApplicationStatus;
      to_status: ApplicationStatus;
      interview: InterviewDetails;
    }
  | {
      type: "stage_changed";
      application: NotificationApplication;
      from_status: ApplicationStatus;
      to_status: ApplicationStatus;
    };

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
}

// A delivery target. Webhooks receive the raw event; email channels send the rendered messages.
export interface NotificationChannel {
  readonly name: string;
  deliver(event: NotificationEvent, messages: EmailMessage[]): Promise<void>;
}

const DELIVERY_TIMEOUT_MS = 5_000;

function oneLine(value: string): string {
  return value.replace(/[\r\n]+/g, " ").trim();
}

function formatUtc(iso: string): string {
  return `${new Date(iso).toLocaleString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "UTC",
  })} UTC`;
}

function interviewLines(interview: InterviewDetails): string[] {
  return [
    `When: ${formatUtc(interview.scheduled_at)}`,
    `Format: ${INTERVIEW_FORMAT_LABELS[interview.format]}`,
    ...(interview.meeting_link ? [`Join link: ${interview.meeting_link}`] : []),
    ...(interview.notes ? [`Notes: ${interview.notes}`] : []),
  ];
}

// Candidates are only told about stages they can see in the portal, never internal steps.
export function buildMessages(event: NotificationEvent): EmailMessage[] {
  const { application } = event;
  const candidate = { to: application.candidate_email, name: application.candidate_name };
  const role = oneLine(application.job_title);

  switch (event.type) {
    case "application_received":
      return [
        {
          to: candidate.to,
          subject: `We received your application for ${role}`,
          text: `Hi ${candidate.name},\n\nThanks for applying for ${role}. We've received your application and the hiring team will take a first look within a few business days.\n\nYou can follow its progress any time in the candidate portal.`,
        },
      ];

    case "interview_scheduled":
      return [
        {
          to: candidate.to,
          subject: `Your interview for ${role} is scheduled`,
          text: [
            `Hi ${candidate.name},`,
            "",
            `Your interview for ${role} is booked.`,
            "",
            ...interviewLines(event.interview),
            "",
            "If this time doesn't work, reply to your recruiter as soon as you can.",
          ].join("\n"),
        },
        {
          to: event.interview.interviewer_email,
          subject: `Interview scheduled: ${oneLine(candidate.name)} for ${role}`,
          text: [
            `You're booked to interview ${candidate.name} for ${role}.`,
            "",
            ...interviewLines(event.interview),
          ].join("\n"),
        },
      ];

    case "stage_changed": {
      if (!isCandidateVisibleChange(event.from_status, event.to_status)) return [];
      const { title, body } = statusEventText(event.to_status);
      return [
        {
          to: candidate.to,
          subject: `Update on your application for ${role}: ${title}`,
          text: `Hi ${candidate.name},\n\n${body}\n\nSee the details in the candidate portal.`,
        },
      ];
    }
  }
}

export function webhookChannel(url: string, secret?: string): NotificationChannel {
  return {
    name: "webhook",
    async deliver(event, messages) {
      const response = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(secret ? { Authorization: `Bearer ${secret}` } : {}),
        },
        body: JSON.stringify({ ...event, occurred_at: new Date().toISOString(), messages }),
        signal: AbortSignal.timeout(DELIVERY_TIMEOUT_MS),
      });
      if (!response.ok) throw new Error(`webhook responded with ${response.status}`);
    },
  };
}

export function smtpChannel(smtp: SmtpConfig): NotificationChannel {
  return {
    name: "smtp",
    async deliver(_event, messages) {
      if (messages.length === 0) return;
      const { createTransport } = await import("nodemailer");
      const transport = smtp.url
        ? createTransport(smtp.url)
        : createTransport({
            host: smtp.host,
            port: smtp.port,
            secure: smtp.port === 465,
            auth: smtp.user ? { user: smtp.user, pass: smtp.pass } : undefined,
          });
      for (const message of messages) await transport.sendMail({ from: smtp.from, ...message });
    },
  };
}

export function configuredChannels(): NotificationChannel[] {
  const { webhookUrl, webhookSecret, smtp } = notificationConfig();
  return [
    ...(webhookUrl ? [webhookChannel(webhookUrl, webhookSecret)] : []),
    ...(smtp ? [smtpChannel(smtp)] : []),
  ];
}

// Never throws and never makes the triggering request fail: delivery problems are only logged.
// With no channel configured it logs the event type and application id (no personal data) and returns.
export async function notify(
  event: NotificationEvent,
  channels: NotificationChannel[] = configuredChannels(),
): Promise<void> {
  if (channels.length === 0) {
    console.info(
      `[talentdesk] notification "${event.type}" for application ${event.application.id} not sent: set NOTIFY_WEBHOOK_URL or SMTP_FROM with SMTP_URL / SMTP_HOST to enable delivery.`,
    );
    return;
  }

  const messages = buildMessages(event);
  const results = await Promise.allSettled(channels.map((channel) => channel.deliver(event, messages)));
  results.forEach((result, index) => {
    if (result.status === "rejected") {
      const reason = result.reason instanceof Error ? result.reason.message : String(result.reason);
      console.error(`[talentdesk] ${channels[index].name} notification "${event.type}" failed: ${reason}`);
    }
  });
}
