import { Router } from "express";
import { DateTime } from "luxon";
import { z } from "zod";
import { configStore } from "./config";
import { configUpdateSchema } from "./schema";
import { computeDailySchedule } from "./scheduler/compute";
import { enqueueUpcoming } from "./scheduler/run";
import { sendMessage } from "./smsGate";
import { requireApiToken } from "./auth";
import { logger } from "./logger";

export const router = Router();

router.get("/health", (_req, res) => {
  res.json({ status: "ok" });
});

router.use(requireApiToken);

router.get("/config", (_req, res) => {
  res.json(configStore.get());
});

router.put("/config", (req, res) => {
  const patch = configUpdateSchema.parse(req.body);
  const updated = configStore.update(patch);
  res.json(updated);
});

router.post("/config/reset", (_req, res) => {
  res.json(configStore.reset());
});

router.get("/schedule/preview", (req, res) => {
  const dateParam = z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .parse(req.query.date);

  const config = configStore.get();
  const dateISO =
    dateParam ?? DateTime.now().setZone(config.timezone).toISODate() ?? "";

  const pings = computeDailySchedule(dateISO, config);
  res.json({
    date: dateISO,
    timezone: config.timezone,
    count: pings.length,
    pings: pings.map((p) => ({
      index: p.index,
      at: p.at.toISOString(),
      localTime: DateTime.fromJSDate(p.at).setZone(config.timezone).toFormat("HH:mm"),
    })),
  });
});

router.post("/schedule/run", async (_req, res) => {
  const summaries = await enqueueUpcoming();
  res.json({ summaries });
});

router.post("/test-sms", async (req, res) => {
  const body = z.object({ text: z.string().min(1).max(500).optional() }).parse(req.body ?? {});
  const config = configStore.get();
  const result = await sendMessage({
    id: `smoke-test-${Date.now()}`,
    phoneNumbers: config.phoneNumbers,
    text: body.text ?? "✅ Test message from smoke-sched",
  });
  if (result.status === "error") {
    logger.error(`Test SMS failed: ${result.error}`);
    res.status(502).json(result);
    return;
  }
  res.json(result);
});
