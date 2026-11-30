import { normalizeCountry } from "./country";

type ValidationRule = (value: string) => string | undefined;
type RowIssues = Record<number, string>;

export type ImportRow = { values: string[]; issues: RowIssues | undefined };
export type ImportResult = {
  headers: string[];
  rows: ImportRow[];
  issueCount: number;
};

const plans = new Set(["free", "pro", "enterprise"]);

function isIsoDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value);
  return (
    Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
}

const rules = new Map<string, ValidationRule>([
  ["customer_id", () => undefined],
  ["first_name", () => undefined],
  ["last_name", () => undefined],
  [
    "email",
    (value) =>
      /^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/.test(value)
        ? undefined
        : "Invalid email format",
  ],
  [
    "signup_date",
    (value) =>
      isIsoDate(value)
        ? undefined
        : "Expected a valid date in YYYY-MM-DD format",
  ],
  [
    "country",
    // A value may be resolvable and still need normalization before it passes validation.
    (value) =>
      normalizeCountry(value) === value
        ? undefined
        : "Expected an uppercase two-letter country code",
  ],
  [
    "plan",
    (value) =>
      plans.has(value) ? undefined : "Expected free, pro, or enterprise",
  ],
  [
    "monthly_spend",
    (value) =>
      /^\d+(?:\.\d{1,2})?$/.test(value)
        ? undefined
        : "Expected a non-negative amount with up to two decimal places",
  ],
]);

function duplicateKey(header: string) {
  if (header === "email") return (value: string) => value.trim().toLowerCase();
  if (header === "customer_id") return (value: string) => value;
}

function validateCell(
  header: string,
  value: string,
  rule: ValidationRule,
  count: number,
) {
  const trimmed = value.trim();
  if (!trimmed) return "Required value is missing";
  if (value !== trimmed) return "Leading or trailing whitespace";
  return (
    rule(value) ??
    (count > 1
      ? header === "email"
        ? "Duplicate email"
        : "Duplicate customer ID"
      : undefined)
  );
}

export function validateRows(
  headers: string[],
  values: string[][],
): ImportResult {
  const columns = headers.flatMap((header, index) => {
    const rule = rules.get(header);
    if (!rule) return [];

    const key = duplicateKey(header);
    const counts = new Map<string, number>();
    if (key) {
      for (const row of values) {
        const value = key(row[index]);
        if (value) counts.set(value, (counts.get(value) ?? 0) + 1);
      }
    }

    return [{ header, index, rule, counts, key }];
  });

  let issueCount = 0;
  const rows = values.map((row): ImportRow => {
    let issues: RowIssues | undefined;
    for (const { header, index, rule, counts, key } of columns) {
      const value = row[index];
      const message = validateCell(
        header,
        value,
        rule,
        key ? (counts.get(key(value)) ?? 0) : 0,
      );
      if (message) (issues ??= {})[index] = message;
    }
    if (issues) issueCount++;
    return { values: row, issues };
  });

  return { headers, rows, issueCount };
}

export function editCell(
  result: ImportResult,
  row: ImportRow,
  index: number,
  value: string,
) {
  const previous = row.values[index];
  row.values[index] = value;

  const header = result.headers[index];
  const rule = rules.get(header);
  if (!rule) return 0;

  let issueDelta = 0;
  const update = (target: ImportRow, count: number) => {
    const hadIssues = Boolean(target.issues);
    const message = validateCell(header, target.values[index], rule, count);
    if (message) {
      (target.issues ??= {})[index] = message;
    } else if (target.issues) {
      delete target.issues[index];
      if (!Object.keys(target.issues).length) target.issues = undefined;
    }
    issueDelta += Number(Boolean(target.issues)) - Number(hadIssues);
  };

  const key = duplicateKey(header);
  if (!key) {
    update(row, 0);
    return issueDelta;
  }

  const oldKey = key(previous);
  const newKey = key(value);
  const oldMatches: ImportRow[] = [];
  const newMatches: ImportRow[] = [];
  for (const candidate of result.rows) {
    const candidateKey = key(candidate.values[index]);
    if (newKey && candidateKey === newKey) newMatches.push(candidate);
    else if (oldKey && candidateKey === oldKey) oldMatches.push(candidate);
  }
  if (!newKey) update(row, 0);
  for (const candidate of oldMatches) update(candidate, oldMatches.length);
  for (const candidate of newMatches) update(candidate, newMatches.length);
  return issueDelta;
}
