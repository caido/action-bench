import { err, ok, Result } from "neverthrow";
import z from "zod";
import type { Json } from "./json";
import { ParserUtils, type CollectedReport } from "./parse";

const CollectedReportSchema = z.object({
  id: z.string().min(1),
  document: z.json(),
});

const MergedReportSchema = z.object({
  type: z.literal("action_bench_merged"),
  schema_version: z.literal(2),
  reports: z.record(z.string(), z.json()),
});

export type MergedReport = {
  type: "action_bench_merged";
  schema_version: 2;
  reports: Record<string, Json>;
};

/** A baseline written by an older, incompatible version of the action. */
export type LegacyBaseline = { legacy: true; type: string };

const reports = (collected: CollectedReport[]): Result<MergedReport, string> => {
  if (collected.length === 0) return err("No JSON reports were collected");

  const ordered = [...collected].sort((left, right) => left.id.localeCompare(right.id));
  const merged: Record<string, Json> = {};

  for (const { id, document } of ordered) {
    if (Object.prototype.hasOwnProperty.call(merged, id)) return err(`Duplicate report id: ${id}`);
    merged[id] = document;
  }

  return ok({ type: "action_bench_merged", schema_version: 2, reports: merged });
};

const collected = (content: string): Result<CollectedReport, string> =>
  ParserUtils.json(content, "collected report").andThen((value) => {
    const result = CollectedReportSchema.safeParse(value);
    return result.success ? ok(result.data as CollectedReport) : err(result.error.message);
  });

const fromText = (content: string): Result<MergedReport | LegacyBaseline, string> =>
  ParserUtils.json(content, "baseline").andThen(
    (value): Result<MergedReport | LegacyBaseline, string> => {
      const result = MergedReportSchema.safeParse(value);
      if (result.success) return ok(result.data as MergedReport);

      const type =
        typeof value === "object" && value !== null && "type" in value ? value.type : undefined;
      if (typeof type === "string" && type !== "action_bench_merged")
        return ok({ legacy: true, type });

      return err(result.error.message);
    },
  );

export const MergeUtils = {
  reports,
  collected,
  fromText,
};
