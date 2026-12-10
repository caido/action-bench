export type Measure = { value: number; unit: string };

type BaseMeasure = { family: string; value: number };

const TIME_FACTORS: Record<string, number> = { ns: 1e-6, µs: 1e-3, us: 1e-3, ms: 1, s: 1000 };

const BYTE_FACTORS: Record<string, number> = {
  b: 1,
  kb: 1_000,
  kib: 1_024,
  mb: 1_000_000,
  mib: 1_048_576,
  gb: 1_000_000_000,
  gib: 1_073_741_824,
};

const MEASURE_PATTERN = /^(-?\d+(?:\.\d+)?)\s*([A-Za-zµμ%][A-Za-zµμ%/]*)$/;

/** Parses strings such as "1.2 ms", "1444 b" or "3 KiB"; returns undefined for anything else. */
export const parseMeasure = (input: string): Measure | undefined => {
  const match = input.trim().match(MEASURE_PATTERN);
  if (!match) return undefined;

  return { value: Number(match[1]), unit: match[2].replace("μ", "µ") };
};

/** Converts a measure to the base unit of its family (ms for time, B for bytes). Unknown units stay as-is. */
export const toBase = (measure: Measure): BaseMeasure => {
  const timeFactor = TIME_FACTORS[measure.unit];
  if (timeFactor !== undefined) return { family: "time", value: measure.value * timeFactor };

  const byteFactor = BYTE_FACTORS[measure.unit.toLowerCase()];
  if (byteFactor !== undefined) return { family: "bytes", value: measure.value * byteFactor };

  return { family: `unit:${measure.unit}`, value: measure.value };
};
