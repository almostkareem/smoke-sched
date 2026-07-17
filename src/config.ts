import { Config, ConfigUpdate, configSchema, configUpdateSchema } from "./schema";

function parseWindows(raw: string | undefined): unknown {
  if (!raw) return undefined;
  try {
    return JSON.parse(raw);
  } catch {
    throw new Error(
      `SMOKING_WINDOWS must be valid JSON, e.g. [{"start":"10:00","end":"13:00"}]`
    );
  }
}

function parsePhoneNumbers(raw: string | undefined): unknown {
  if (!raw) return undefined;
  return raw.split(",").map((s) => s.trim()).filter(Boolean);
}

function envDefaults(): Config {
  const candidate = {
    cigarettesPerDay: Number(process.env.CIGARETTES_PER_DAY ?? 10),
    windows: parseWindows(process.env.SMOKING_WINDOWS) ?? [
      { start: "10:00", end: "13:00" },
      { start: "20:00", end: "22:00" },
    ],
    timezone: process.env.TIMEZONE ?? "Africa/Casablanca",
    phoneNumbers: parsePhoneNumbers(process.env.PHONE_NUMBERS),
    messageTemplate:
      process.env.MESSAGE_TEMPLATE ?? "🚬 Smoke break reminder ({{index}}/{{count}})",
    daysAhead: Number(process.env.DAYS_AHEAD ?? 2),
    jitterMinutes: Number(process.env.JITTER_MINUTES ?? 10),
  };

  const result = configSchema.safeParse(candidate);
  if (!result.success) {
    throw new Error(
      `Invalid configuration from environment variables:\n${result.error.issues
        .map((i) => `  - ${i.path.join(".")}: ${i.message}`)
        .join("\n")}`
    );
  }
  return result.data;
}

class ConfigStore {
  private base: Config;
  private overrides: ConfigUpdate = {};

  constructor() {
    this.base = envDefaults();
  }

  get(): Config {
    return { ...this.base, ...this.overrides };
  }

  update(patch: ConfigUpdate): Config {
    const parsed = configUpdateSchema.parse(patch);
    const merged = { ...this.get(), ...parsed };
    // full re-validation so partial updates can't produce an inconsistent whole
    this.overrides = { ...this.overrides, ...configSchema.parse(merged) };
    return this.get();
  }

  reset(): Config {
    this.overrides = {};
    return this.get();
  }
}

export const configStore = new ConfigStore();

export const smsGateConfig = {
  baseUrl: process.env.SMS_GATE_BASE_URL ?? "https://api.sms-gate.app/3rdparty/v1",
  username: process.env.SMS_GATE_USERNAME ?? "",
  password: process.env.SMS_GATE_PASSWORD ?? "",
  deviceId: process.env.SMS_GATE_DEVICE_ID || undefined,
};

export const serverConfig = {
  port: Number(process.env.PORT ?? 3000),
  apiToken: process.env.API_TOKEN || undefined,
  cronSchedule: process.env.CRON_SCHEDULE ?? "5 0 * * *",
};

export function assertSmsGateConfigured(): void {
  if (!smsGateConfig.username || !smsGateConfig.password) {
    throw new Error(
      "SMS_GATE_USERNAME and SMS_GATE_PASSWORD must be set (from the SMS Gate app's Cloud server card)."
    );
  }
}
