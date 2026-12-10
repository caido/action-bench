import type { Config, RuleSet } from "./parse";

export type Rules = {
  thresholds: [string[], number][];
  arrayKeys: [string[], string][];
  ignore: string[][];
};

export const splitPath = (path: string): string[] => path.split(".").filter(Boolean);

export const formatPath = (segments: string[]): string => segments.join(".");

const matchSegment = (pattern: string, segment: string): boolean => {
  if (pattern === "*") return true;
  if (!pattern.includes("*")) return pattern === segment;

  const source = pattern
    .split("*")
    .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, "\\$&"))
    .join(".*");

  return new RegExp(`^${source}$`).test(segment);
};

/**
 * Matches path segments against a pattern: `*` matches one segment, `**` any number of segments,
 * and `*` inside a segment matches any characters (`hotpath::*`).
 */
export const matchPath = (pattern: string[], segments: string[]): boolean => {
  if (pattern.length === 0) return segments.length === 0;

  const [head, ...rest] = pattern;

  if (head === "**") {
    for (let index = 0; index <= segments.length; index += 1) {
      if (matchPath(rest, segments.slice(index))) return true;
    }
    return false;
  }

  if (segments.length === 0) return false;
  if (!matchSegment(head, segments[0])) return false;

  return matchPath(rest, segments.slice(1));
};

export const normalizeGroup = (group: string): string => group.replace(/\/+$/, "");

/** `sum/memory` matches report ids `sum/memory` and `sum/memory/...`, but not `sum/memoryx`. */
export const isInGroup = (reportId: string, group: string): boolean => {
  const normalized = normalizeGroup(group);
  return reportId === normalized || reportId.startsWith(`${normalized}/`);
};

/** Collects the defaults, then every matching report prefix from the broadest to the most specific. */
export const resolveRules = (config: Config, reportId: string): Rules => {
  const ruleSets: RuleSet[] = [
    config.defaults,
    ...Object.entries(config.reports)
      .filter(([group]) => isInGroup(reportId, group))
      .sort(([left], [right]) => normalizeGroup(left).length - normalizeGroup(right).length)
      .map(([, ruleSet]) => ruleSet),
  ];

  return {
    thresholds: ruleSets.flatMap((ruleSet) =>
      Object.entries(ruleSet.thresholds).map(([path, value]): [string[], number] => [
        splitPath(path),
        value,
      ]),
    ),
    arrayKeys: ruleSets.flatMap((ruleSet) =>
      Object.entries(ruleSet.arrayKeys).map(([path, key]): [string[], string] => [
        splitPath(path),
        key,
      ]),
    ),
    ignore: ruleSets.flatMap((ruleSet) => ruleSet.ignore.map(splitPath)),
  };
};

/** Returns the value of the last pattern that matches the path. */
export const lookup = <T>(entries: [string[], T][], segments: string[]): T | undefined => {
  let found: T | undefined;

  for (const [pattern, value] of entries) {
    if (matchPath(pattern, segments)) found = value;
  }

  return found;
};

export const isIgnored = (rules: Rules, segments: string[]): boolean =>
  rules.ignore.some((pattern) => matchPath(pattern, segments));
