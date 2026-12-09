import * as github from "@actions/github";

const MARKER = "<!-- action-bench-report -->";

import type { Change, Comparison } from "./compare";
import type { HotpathReport } from "../utils";
import { err, ok, Result } from "neverthrow";

type Metric = "timing" | "allocations" | "icount";

function formatValue(metric: Metric, value: number): string {
  switch (metric) {
    case "allocations": {
      return `${value.toFixed(0)} B`;
    }
    case "timing": {
      return `${value.toFixed(3)} ms`;
    }
    case "icount": {
      return `${value.toFixed(2)}`;
    }
  }
}

function table(metric: Metric, changes: Change[]): string {
  if (changes.length === 0) return "_No functions changed._";

  const rows = changes
    .map((change) => {
      const trend = change.deltaPercent > 0 ? "🔴" : change.deltaPercent < 0 ? "🟢" : "➖";
      const delta = `${trend} ${change.deltaPercent > 0 ? "+" : ""}${change.deltaPercent.toFixed(2)}%`;
      const status = change.exceedsThreshold ? " ⚠️" : "";
      return `| \`${change.functionId}\` | ${formatValue(metric, change.before)} | ${formatValue(metric, change.after)} | ${delta}${status} |`;
    })
    .join("\n");

  return ["| Function | Before | After | Difference |", "|---|---:|---:|---:|", rows].join("\n");
}

type PullRequestCommentOptions = {
  comparison?: Comparison;
  hasRegression?: boolean;
  includeMetrics: boolean;
  summary?: string;
};

function metricsTable(reports: Map<string, HotpathReport>): string {
  const rows: string[] = [];

  for (const [benchmark, report] of reports) {
    const functionIds = new Set([
      ...report.timing.keys(),
      ...report.allocations.keys(),
      ...report.icount.keys(),
    ]);

    for (const functionId of functionIds) {
      rows.push(
        `| \`${benchmark} :: ${functionId}\` | ${formatAverage("timing", report.timing.get(functionId))} | ${formatAverage("allocations", report.allocations.get(functionId))} | ${formatAverage("icount", report.icount.get(functionId))} |`,
      );
    }
  }

  if (rows.length === 0) return "_No functions were reported._";

  return [
    "| Function | Avg time | Avg allocations | Avg icount |",
    "|---|---:|---:|---:|",
    ...rows,
  ].join("\n");
}

function formatAverage(metric: Metric, value: number | undefined): string {
  return value === undefined ? "—" : formatValue(metric, value);
}

export const updatePullRequestComment = async (
  token: string,
  currentReports: Map<string, HotpathReport>,
  options: PullRequestCommentOptions,
): Promise<Result<string, string>> => {
  const pullRequest = github.context.payload.pull_request;
  if (!pullRequest) return err("not a pull request");

  const { owner, repo } = github.context.repo;
  const octokit = github.getOctokit(token);
  const issueNumber = pullRequest.number;

  const comparison = options.comparison;
  const hasRegression = options.hasRegression ?? false;
  const changedCount = comparison ? comparison.timing.length + comparison.allocations.length : 0;
  const summary = comparison
    ? comparison.newFunctions.length > 0
      ? `New functions without a comparison: ${comparison.newFunctions.map((id) => `\`${id}\``).join(", ")}.`
      : changedCount === 0
        ? `All good for the ${comparison.trackedFunctionCount} tracked functions.`
        : hasRegression
          ? "Some metrics exceed their regression thresholds."
          : "No metrics exceed their regression thresholds."
    : (options.summary ?? "Benchmark averages collected.");

  const body = [
    MARKER,
    `## ${hasRegression ? "❌" : "✅"} action-bench`,
    summary,
    ...(options.includeMetrics ? ["### Collected averages", metricsTable(currentReports)] : []),
    ...(comparison
      ? [
          "<details>",
          "<summary>Show differences</summary>",
          "",
          "### Timing",
          table("timing", comparison.timing),
          "",
          "### Allocations",
          table("allocations", comparison.allocations),
          "",
          "### Icount",
          table("icount", comparison.icount),
          "</details>",
        ]
      : []),
  ].join("\n");

  const comments = await octokit.paginate(octokit.rest.issues.listComments, {
    owner,
    repo,
    issue_number: issueNumber,
    per_page: 100,
  });

  let existing;

  for (const comment of comments) {
    if (comment.body?.includes(MARKER)) {
      existing = comment;
      break;
    }
  }

  if (existing) {
    await octokit.rest.issues.updateComment({
      owner,
      repo,
      comment_id: existing.id,
      body,
    });
  } else {
    await octokit.rest.issues.createComment({
      owner,
      repo,
      issue_number: issueNumber,
      body,
    });
  }

  return ok("Updated action-bench pull request comment");
};
