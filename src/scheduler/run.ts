import { DateTime } from "luxon";
import { configStore } from "../config";
import { computeDailySchedule, Ping } from "./compute";
import { sendMessage } from "../smsGate";
import { logger } from "../logger";

function renderTemplate(template: string, ping: Ping, count: number): string {
  return template
    .replace(/\{\{\s*index\s*\}\}/g, String(ping.index))
    .replace(/\{\{\s*count\s*\}\}/g, String(count));
}

export interface EnqueueSummary {
  date: string;
  enqueued: number;
  alreadyScheduled: number;
  skippedPast: number;
  failed: number;
  pings: Ping[];
}

/** Computes and enqueues one day's pings. Past-due times (relative to now) are skipped. */
export async function enqueueDay(dateISO: string): Promise<EnqueueSummary> {
  const config = configStore.get();
  const pings = computeDailySchedule(dateISO, config);

  const summary: EnqueueSummary = {
    date: dateISO,
    enqueued: 0,
    alreadyScheduled: 0,
    skippedPast: 0,
    failed: 0,
    pings,
  };

  const now = Date.now();
  for (const ping of pings) {
    if (ping.at.getTime() <= now + 30_000) {
      summary.skippedPast++;
      continue;
    }

    const result = await sendMessage({
      id: ping.id,
      phoneNumbers: config.phoneNumbers,
      text: renderTemplate(config.messageTemplate, ping, config.cigarettesPerDay),
      scheduleAt: ping.at,
    });

    if (result.status === "enqueued") {
      summary.enqueued++;
    } else if (result.status === "already_scheduled") {
      summary.alreadyScheduled++;
    } else {
      summary.failed++;
      logger.error(`Failed to enqueue ${ping.id}: ${result.error}`);
    }
  }

  return summary;
}

/** Enqueues pings for today through today + daysAhead - 1, in the configured timezone. */
export async function enqueueUpcoming(): Promise<EnqueueSummary[]> {
  const config = configStore.get();
  const today = DateTime.now().setZone(config.timezone).startOf("day");

  const summaries: EnqueueSummary[] = [];
  for (let i = 0; i < config.daysAhead; i++) {
    const dateISO = today.plus({ days: i }).toISODate();
    if (!dateISO) continue;
    const summary = await enqueueDay(dateISO);
    summaries.push(summary);
    logger.info(
      `Enqueue ${dateISO}: ${summary.enqueued} new, ${summary.alreadyScheduled} already scheduled, ` +
        `${summary.skippedPast} skipped (past), ${summary.failed} failed`
    );
  }
  return summaries;
}
