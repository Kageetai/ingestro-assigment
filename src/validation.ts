type ValidationRule = (value: string) => string | undefined;
type RowIssues = Record<number, string>;

export type ImportRow = { values: string[]; issues: RowIssues | undefined };
export type ImportResult = {
  headers: string[];
  rows: ImportRow[];
  issueCount: number;
};

const countries = new Set(["DE", "FR", "IT", "ES", "NL", "PL", "GB", "US"]);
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
    (value) =>
      countries.has(value)
        ? undefined
        : "Expected DE, FR, IT, ES, NL, PL, GB, or US",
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

export function validateRows(
  headers: string[],
  values: string[][],
): ImportResult {
  const columns = headers.flatMap((header, index) => {
    const rule = rules.get(header);
    if (!rule) return [];

    const key =
      header === "email"
        ? (value: string) => value.trim().toLowerCase()
        : header === "customer_id"
          ? (value: string) => value
          : undefined;
    const counts = new Map<string, number>();
    if (key) {
      for (const row of values) {
        const value = key(row[index]);
        if (value) counts.set(value, (counts.get(value) ?? 0) + 1);
      }
    }

    return [
      {
        index,
        rule,
        counts,
        key,
        duplicateMessage:
          header === "email" ? "Duplicate email" : "Duplicate customer ID",
      },
    ];
  });

  let issueCount = 0;
  const rows = values.map((row): ImportRow => {
    let issues: RowIssues | undefined;
    for (const { index, rule, counts, key, duplicateMessage } of columns) {
      const value = row[index];
      const trimmed = value.trim();
      const message = !trimmed
        ? "Required value is missing"
        : value !== trimmed
          ? "Leading or trailing whitespace"
          : (rule(value) ??
            (key && (counts.get(key(value)) ?? 0) > 1
              ? duplicateMessage
              : undefined));
      if (message) (issues ??= {})[index] = message;
    }
    if (issues) issueCount++;
    return { values: row, issues };
  });

  return { headers, rows, issueCount };
}
