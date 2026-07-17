import express, { NextFunction, Request, Response } from "express";
import cron from "node-cron";
import { ZodError } from "zod";
import { serverConfig, configStore, assertSmsGateConfigured } from "./config";
import { router } from "./routes";
import { enqueueUpcoming } from "./scheduler/run";
import { logger } from "./logger";

const app = express();
app.use(express.json());
app.use(router);

app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof ZodError) {
    res.status(400).json({ error: "Invalid request", issues: err.issues });
    return;
  }
  logger.error("Unhandled error", err);
  res.status(500).json({ error: "Internal server error" });
});

app.listen(serverConfig.port, () => {
  logger.info(`smoke-sched listening on port ${serverConfig.port}`);
});

if (!serverConfig.apiToken) {
  logger.warn(
    "API_TOKEN is not set — /config, /schedule/run and /test-sms are open to anyone who can reach this service."
  );
}

try {
  assertSmsGateConfigured();

  // Run once at boot so a fresh deploy doesn't wait for the next cron tick.
  enqueueUpcoming().catch((err) => logger.error("Initial enqueue failed", err));

  const { timezone } = configStore.get();
  cron.schedule(serverConfig.cronSchedule, () => {
    enqueueUpcoming().catch((err) => logger.error("Scheduled enqueue failed", err));
  }, { timezone });

  logger.info(
    `Cron scheduled: "${serverConfig.cronSchedule}" (${timezone}) enqueues the next ${configStore.get().daysAhead} day(s) of pings`
  );
} catch (err) {
  logger.error(
    "SMS Gate is not configured — scheduling is disabled until SMS_GATE_USERNAME/SMS_GATE_PASSWORD are set.",
    err
  );
}
