import { z } from "zod";
import { IANAZone } from "luxon";

const timeOfDay = z
  .string()
  .regex(/^([01]\d|2[0-3]):([0-5]\d)$/, "must be HH:MM in 24h format");

export const windowSchema = z
  .object({
    start: timeOfDay,
    end: timeOfDay,
  })
  .refine((w) => w.start < w.end, {
    message: "window start must be before end (windows may not cross midnight)",
    path: ["end"],
  });

export const phoneNumber = z
  .string()
  .regex(/^\+?[1-9]\d{6,14}$/, "must be an E.164-ish phone number");

export const configSchema = z.object({
  cigarettesPerDay: z.number().int().min(1).max(100),
  windows: z.array(windowSchema).min(1),
  timezone: z.string().refine((tz) => IANAZone.isValidZone(tz), {
    message: "must be a valid IANA timezone, e.g. America/New_York",
  }),
  phoneNumbers: z.array(phoneNumber).min(1),
  messageTemplate: z.string().min(1).max(500),
  daysAhead: z.number().int().min(1).max(7),
  jitterMinutes: z.number().int().min(0).max(30),
});

export type Config = z.infer<typeof configSchema>;

export const configUpdateSchema = configSchema.partial();
export type ConfigUpdate = z.infer<typeof configUpdateSchema>;
