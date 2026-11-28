import { createHash } from "node:crypto";
import { environment } from "../environment.mjs";
import { hostRecipients, recipientMode } from "./config.mjs";
import { visitWindow } from "./visit-window.mjs";

export const reviewReminderChannel = "host_review_reminder";
const day = 86_400_000;
const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (c) =>
  ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" })[c]);

export function reviewReminderAt(booking, submittedAt) {
  const visitMilestone = [booking.startsAt, booking.endsAt, booking.expiresAt]
    .find((at) => Number.isFinite(at) && at > submittedAt);
  const remaining = (visitMilestone ?? Infinity) - submittedAt;
  return submittedAt + (remaining < day ? Math.floor(remaining / 2) : day);
}

export function reviewReminderJob(booking, config, { now, eventId, sourceContext = {} }) {
  const id = createHash("sha256")
    .update(config.environment + ":booking-review-reminder:" + booking.id)
    .digest("hex");
  return {
    schemaVersion: 1,
    templateVersion: "email-v1-review-reminder",
    id,
    owner: booking.owner,
    bookingId: booking.id,
    environment: config.environment,
    sourceEventId: eventId || "review-reminder:" + id,
    sourceContext,
    channel: reviewReminderChannel,
    ...hostRecipients(config),
    recipientMode: recipientMode(config),
    from: config.from,
    replyTo: config.replyTo,
    test: config.test,
    invoiceId: null,
    subjectPrefix: config.test ? "[PRE-PROD TEST] " : "",
    snapshot: {
      reference: booking.reference,
      kind: booking.kind || "legacy",
      arrival: booking.arrival,
      departure: booking.departure,
      startsAt: booking.startsAt || 0,
      endsAt: booking.endsAt || 0,
    },
    status: "queued",
    version: 1,
    attempts: 0,
    nextAttemptAt: Math.max(now, reviewReminderAt(booking, booking.createdAt ?? now)),
    createdAt: now,
  };
}

export function reviewReminderTemplate(job) {
  const reference = job.snapshot.reference;
  const visit = visitWindow(job.snapshot);
  const url = environment.origin + "/admin/#bookings";
  const title = "A booking request still needs your review";
  const subject = job.subjectPrefix + title + " · " + reference;
  const detail = "Check the current availability in Host Studio and record your decision. If the visit window has passed, you can close the request by declining it.";
  const text = [subject, "Booking " + reference, visit, detail, "Open Host Studio · " + url].join("\n\n");
  const html = `<!doctype html><html lang="en"><body style="background:#f4f5ee;color:#163e2d;font:16px/1.6 Arial,sans-serif;padding:20px">
    <main style="background:#fffdf7;max-width:600px;margin:auto;padding:24px">
      <p><strong>Aroha Retreat</strong></p>
      ${job.test ? "<p><strong>PRE-PRODUCTION TEST</strong></p>" : ""}
      <h1 style="font:28px Georgia,serif">${title}</h1>
      <p><strong>Booking ${escapeHtml(reference)}</strong><br>${escapeHtml(visit)}</p>
      <p>${detail}</p>
      <p><a href="${url}" style="color:#163e2d;font-weight:bold">Open Host Studio</a></p>
    </main></body></html>`;
  return { subject, text, html };
}
