import { brand } from "./brand";
import { endTime, formatDate, formatDateTime, formatTime } from "./dates";
import type { AgendaItem, Meeting } from "./types";

const c = brand.colors;
// Email clients don't load web fonts reliably: Arial is the official fallback.
const HEAD = "'General Sans', Arial, Helvetica, sans-serif";
const BODY = "Arial, Helvetica, sans-serif";

function esc(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function logoUrl() {
  return `${(process.env.APP_URL ?? "").replace(/\/$/, "")}${brand.logos.onBlue}`;
}

/** Layout follows the SPS email-invite family: blue header with logo and
 *  school lock-up, white body, tagline band at the foot. */
function layout(heading: string, highlight: string, body: string) {
  return `<!doctype html><html><body style="margin:0;background:${c.cream};font-family:${BODY};color:${c.black}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${c.cream};padding:24px 0"><tr><td align="center">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:${c.white}">
<tr><td style="background:${c.blue};padding:22px 28px 24px">
  <img src="${logoUrl()}" width="64" alt="Salwan Public School" style="display:block;width:64px;height:auto;border:0">
  <div style="font-family:${HEAD};font-weight:600;font-size:13px;letter-spacing:.05em;color:${c.white};margin-top:10px">${esc(brand.lockupName)}</div>
  <div style="font-family:${HEAD};font-size:16px;color:${c.white};margin-top:14px">${esc(heading)}</div>
  <div style="font-family:${HEAD};font-weight:600;font-size:22px;line-height:1.25;color:${c.yellow};margin-top:4px">${esc(highlight)}</div>
</td></tr>
<tr><td style="padding:26px 28px 8px;font-size:15px;line-height:1.6">${body}</td></tr>
<tr><td style="padding:8px 28px 22px;font-size:12px;color:#555555">This link is personal to you. Kindly do not forward it.</td></tr>
<tr><td style="padding:0">
  <div style="height:2px;background:${c.yellow};margin-bottom:3px;font-size:0;line-height:0">&nbsp;</div>
  <div style="height:2px;background:${c.yellow};margin-bottom:3px;font-size:0;line-height:0">&nbsp;</div>
  <div style="height:2px;background:${c.yellow};margin-bottom:3px;font-size:0;line-height:0">&nbsp;</div>
  <div style="background:${c.yellow};color:${c.blue};text-align:center;font-family:${HEAD};font-weight:600;font-size:13px;padding:8px 10px">${esc(brand.tagline)}</div>
</td></tr>
</table></td></tr></table></body></html>`;
}

function button(href: string, label: string) {
  return `<p style="margin:24px 0"><a href="${href}" style="background:${c.yellow};color:${c.blue};text-decoration:none;padding:12px 24px;border-radius:999px;font-weight:bold;display:inline-block">${esc(label)}</a></p>`;
}

function pill(label: string) {
  return `<span style="display:inline-block;background:${c.yellow};color:${c.black};font-family:${HEAD};font-weight:600;font-size:11px;letter-spacing:.04em;padding:3px 9px;border-radius:999px">${label}</span>`;
}

function detailsTable(m: Meeting) {
  const row = (k: string, v: string) =>
    `<tr><td style="padding:5px 12px 5px 0;white-space:nowrap;vertical-align:top">${pill(k)}</td><td style="padding:5px 0;font-weight:bold">${esc(v)}</td></tr>`;
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:14px 0">
${row("DATE &amp; TIME", `${formatDate(m.meeting_date)} | ${formatTime(m.start_time)} – ${formatTime(endTime(m.start_time, m.duration_min))}`)}
${row("VENUE", m.venue || "To be announced")}
</table>`;
}

function agendaList(items: AgendaItem[]) {
  if (!items.length) return "<p><em>The agenda will follow.</em></p>";
  return `<ol style="padding-left:20px;margin:8px 0">${items
    .map((i) => `<li style="margin:4px 0">${esc(i.title)}${i.duration_min ? ` <span style="color:#555555">(${i.duration_min} min)</span>` : ""}</li>`)
    .join("")}</ol>`;
}

export function inviteEmail(opts: {
  name: string; meeting: Meeting; agenda: AgendaItem[]; link: string; isUpdate?: boolean;
}) {
  const { name, meeting: m, agenda, link, isUpdate } = opts;
  const subject = `${isUpdate ? "Updated: " : ""}${m.title} — ${formatDate(m.meeting_date)}, ${formatTime(m.start_time)}`;
  const deadline = m.points_deadline
    ? `<p>If you would like to raise a point for discussion, kindly add it before <strong>${formatDateTime(m.points_deadline)}</strong>.</p>`
    : `<p>If you would like to raise a point for discussion, you can add it using the button below.</p>`;
  const html = layout(isUpdate ? "Updated details for the faculty meeting" : "You are cordially invited to the faculty meeting", m.title, `
<p>Dear ${esc(name)},</p>
<p>${isUpdate ? "Kindly note that the details of the faculty meeting have been updated, as given below." : "We request your presence at the faculty meeting. The details are given below."}</p>
${detailsTable(m)}
<p style="font-family:${HEAD};font-weight:600;color:${c.blue};margin-bottom:0">Agenda</p>
${agendaList(agenda)}
${deadline}
${button(link, "View agenda / add your point")}`);
  const text = `Dear ${name},\n\n${m.title}\nDate: ${formatDate(m.meeting_date)}\nTime: ${formatTime(m.start_time)}\nVenue: ${m.venue || "TBA"}\n\nAgenda:\n${agenda.map((a, i) => `${i + 1}. ${a.title}`).join("\n")}\n\nView the agenda or add a point: ${link}`;
  return { subject, html, text };
}

export function reminderEmail(opts: { name: string; meeting: Meeting; link: string }) {
  const { name, meeting: m, link } = opts;
  const subject = `Reminder: ${m.title} tomorrow at ${formatTime(m.start_time)}`;
  const html = layout("Reminder: faculty meeting tomorrow", m.title, `
<p>Dear ${esc(name)},</p>
<p>This is a gentle reminder about tomorrow's faculty meeting. We look forward to seeing you.</p>
${detailsTable(m)}
${button(link, "View agenda")}`);
  const text = `Dear ${name},\n\nReminder: ${m.title}\n${formatDate(m.meeting_date)}, ${formatTime(m.start_time)}, ${m.venue || ""}\n\nAgenda: ${link}`;
  return { subject, html, text };
}

export function minutesEmail(opts: { name: string; meeting: Meeting; link: string }) {
  const { name, meeting: m, link } = opts;
  const subject = `Minutes: ${m.title} (${formatDate(m.meeting_date)})`;
  const html = layout("Minutes of the faculty meeting", m.title, `
<p>Dear ${esc(name)},</p>
<p>The final minutes of the faculty meeting held on ${formatDate(m.meeting_date)} are now available.</p>
<p>Kindly read them, including any action items assigned to you, and click <strong>"I have read the minutes"</strong> on the page. A printed copy will be circulated for signatures.</p>
${button(link, "Read the minutes")}`);
  const text = `Dear ${name},\n\nThe minutes of ${m.title} (${formatDate(m.meeting_date)}) are ready. Please read and acknowledge: ${link}`;
  return { subject, html, text };
}
