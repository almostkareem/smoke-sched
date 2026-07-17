import { DateTime } from "luxon";
import { Config } from "../schema";

export interface Ping {
  id: string;
  index: number;
  at: Date;
}

/** Largest-remainder allocation of `total` integer units across `weights`, proportionally. */
function allocate(weights: number[], total: number): number[] {
  const sumW = weights.reduce((a, b) => a + b, 0);
  if (sumW <= 0) return weights.map(() => 0);

  const raw = weights.map((w) => (w / sumW) * total);
  const floors = raw.map(Math.floor);
  const allocated = floors.reduce((a, b) => a + b, 0);
  const remainder = total - allocated;

  const order = raw
    .map((r, i) => ({ i, frac: r - Math.floor(r) }))
    .sort((a, b) => b.frac - a.frac);

  const result = [...floors];
  for (let k = 0; k < remainder; k++) {
    result[order[k % order.length].i]++;
  }
  return result;
}

function randomInRange(min: number, max: number): number {
  if (max <= min) return 0;
  return min + Math.random() * (max - min);
}

/**
 * Computes ping instants for a single calendar day in the configured timezone.
 * `dateISO` is a YYYY-MM-DD string interpreted in `config.timezone`.
 */
export function computeDailySchedule(dateISO: string, config: Config): Ping[] {
  const zone = config.timezone;
  const windowBounds = config.windows.map((w) => {
    const [sh, sm] = w.start.split(":").map(Number);
    const [eh, em] = w.end.split(":").map(Number);
    const start = DateTime.fromISO(dateISO, { zone }).set({
      hour: sh,
      minute: sm,
      second: 0,
      millisecond: 0,
    });
    const end = DateTime.fromISO(dateISO, { zone }).set({
      hour: eh,
      minute: em,
      second: 0,
      millisecond: 0,
    });
    return { start, end, durationMinutes: end.diff(start, "minutes").minutes };
  });

  const counts = allocate(
    windowBounds.map((w) => w.durationMinutes),
    config.cigarettesPerDay
  );

  const instants: DateTime[] = [];

  windowBounds.forEach(({ start, durationMinutes }, wi) => {
    const count = counts[wi];
    if (count <= 0) return;
    const slot = durationMinutes / count;
    for (let i = 0; i < count; i++) {
      const center = start.plus({ minutes: slot * (i + 0.5) });
      const maxJitter = Math.max(0, Math.min(config.jitterMinutes, slot / 2 - 0.5));
      const jitter = randomInRange(-maxJitter, maxJitter);
      instants.push(center.plus({ minutes: jitter }));
    }
  });

  instants.sort((a, b) => a.toMillis() - b.toMillis());

  return instants.map((dt, i) => ({
    id: `smoke-${dateISO}-${i + 1}`,
    index: i + 1,
    at: dt.toJSDate(),
  }));
}
