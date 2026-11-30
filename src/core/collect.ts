import { readFile } from "node:fs/promises";
import { type UseR2Client } from "../r2";
import { ParserUtils } from "../utils";
import { err, ok, Result } from "neverthrow";

export const collectReports = async (
  client: UseR2Client,
  reportPaths: string[],
): Promise<Result<string, string>> => {
  if (reportPaths.length === 0) {
    return err("At least one report path is required");
  }

  const messages: string[] = [];

  for (const reportPath of reportPaths) {
    const contents = await readFile(reportPath, "utf8");
    const result = ParserUtils.hotpathReport(contents);

    if (result.isErr()) return err(result.error);

    const report = result.value;
    const benchmark = report.meta.criterion.benchmark;
    const key = await client.uploadTemporaryReport(
      benchmark,
      JSON.stringify(report),
    );

    messages.push(`Collected Hotpath report for ${benchmark} at ${key}`);
  }

  return ok(messages.join("\n"));
};
