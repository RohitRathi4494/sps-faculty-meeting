import "server-only";
import nodemailer, { type Transporter } from "nodemailer";
import { db } from "./supabase/admin";

let transporter: Transporter | null = null;

function getTransporter() {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: "smtp.gmail.com",
      port: 465,
      secure: true,
      // Google shows app passwords as "abcd efgh ijkl mnop"; the spaces are not part of it.
      auth: { user: process.env.SMTP_USER, pass: (process.env.SMTP_APP_PASSWORD ?? "").replace(/\s+/g, "") },
    });
  }
  return transporter;
}

export interface OutgoingMail {
  to: string;
  subject: string;
  html: string;
  text: string;
  meetingId: string;
  staffId: string;
  kind: "invite" | "reminder" | "minutes" | "update";
}

/** Readable failure reason for email_log, even when the error message is empty. */
function describeError(e: unknown): string {
  if (!(e instanceof Error)) return String(e) || "Unknown error";
  const x = e as Error & { code?: string; responseCode?: number; response?: string };
  const parts = [x.name !== "Error" ? x.name : "", x.code ?? "", x.responseCode ? String(x.responseCode) : "", x.message, x.response ?? ""]
    .filter(Boolean);
  return [...new Set(parts)].join(" | ") || "Unknown error";
}

/** Sends one by one (Gmail allows ~2,000/day), logs every attempt, never throws. */
export async function sendAll(mails: OutgoingMail[]) {
  const from = `"${process.env.MAIL_FROM_NAME ?? "Faculty Meeting"}" <${process.env.SMTP_USER}>`;
  let sent = 0;
  const failed: string[] = [];
  for (const m of mails) {
    let ok = true;
    let error: string | null = null;
    try {
      await getTransporter().sendMail({ from, to: m.to, subject: m.subject, html: m.html, text: m.text });
      sent++;
    } catch (e) {
      ok = false;
      error = describeError(e);
      console.error(`[mail] ${m.kind} to ${m.to} failed:`, e);
      failed.push(m.to);
    }
    await db().from("email_log").insert({
      meeting_id: m.meetingId, staff_id: m.staffId, kind: m.kind, to_email: m.to, ok, error,
    });
  }
  return { sent, failed };
}
