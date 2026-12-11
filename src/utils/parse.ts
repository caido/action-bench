import { basename, extname } from "node:path";
import { err, ok, Result } from "neverthrow";
import { z } from "zod";
import { parse } from "yaml";
import { type Json } from "./json";

const RuleSetSchema = z.object({
  thresholds: z.record(z.string().min(1), z.number().min(0)).default({}),
  arrayKeys: z.record(z.string().min(1), z.string().min(1)).default({}),
  include: z.array(z.string().min(1)).default([]),
  ignore: z.array(z.string().min(1)).default([]),
});

const ConfigSchema = z.object({
  strict: z.boolean().default(true),
  commentMetrics: z.boolean().default(true),
  referenceBranch: z.string().min(1),
  retention: z.number().int().min(1).default(5),
  defaults: RuleSetSchema.prefault({}),
  reports: z.record(z.string().min(1), RuleSetSchema.prefault({})).default({}),
});

export type RuleSet = z.infer<typeof RuleSetSchema>;
export type Config = z.infer<typeof ConfigSchema>;

export type CollectedReport = { id: string; document: Json };

const config = (content: string): Result<Config, string> => {
  const value = parse(content);
  const result = ConfigSchema.safeParse(value);

  if (!result.success) return err(result.error.message);

  return ok(result.data);
};

const safeParseJson = (content: string, source: string): Result<Json, string> => {
  try {
    return ok(JSON.parse(content) as Json);
  } catch (error) {
    return err(`Invalid JSON in ${source}: ${error instanceof Error ? error.message : error}`);
  }
};

/** Parses one JSON report; its id is the file name without extension. */
const jsonReport = (content: string, filePath: string): Result<CollectedReport, string> => {
  const document = safeParseJson(content, filePath);
  if (document.isErr()) return err(document.error);

  const id = basename(filePath, extname(filePath));
  return id
    ? ok({ id, document: document.value })
    : err(`Cannot derive a report id from ${filePath}`);
};

export const ParserUtils = {
  config,
  json: safeParseJson,
  jsonReport,
};
