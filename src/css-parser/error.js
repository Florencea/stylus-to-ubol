export const MAX_CSS_ERRORS = 20;

const formatIssueLocation = (issue) => {
  const parts = [];
  if (issue.styleName !== undefined && issue.styleName.length > 0) {
    parts.push(`style "${issue.styleName}"`);
  }
  if (issue.sectionIndex !== undefined) {
    parts.push(`section #${issue.sectionIndex}`);
  }
  if (issue.domain !== undefined && issue.domain.length > 0) {
    parts.push(`domain: ${issue.domain}`);
  }

  const scope = parts.length > 0 ? ` in ${parts.join(", ")}` : "";
  const linePrefix = String(issue.line);
  const pad = " ".repeat(linePrefix.length);
  const caretOffset = Math.max(0, issue.column - 1);

  const lines = [
    `CSS Parse Error${scope} at line ${issue.line}, column ${issue.column}:`,
    `  ${issue.message}`,
  ];

  if (issue.snippet !== undefined) {
    lines.push(
      `  ${linePrefix} | ${issue.snippet}`,
      `  ${pad} | ${" ".repeat(caretOffset)}^`,
    );
  }

  return lines.join("\n");
};

export const formatCssParseIssues = (issues, totalCount = issues.length) => {
  const formatted = issues
    .map((issue) => formatIssueLocation(issue))
    .join("\n\n");
  if (totalCount > issues.length) {
    const remaining = totalCount - issues.length;
    return `${formatted}\n\n... and ${remaining} more CSS error${remaining === 1 ? "" : "s"}.`;
  }
  return formatted;
};

export class CssParseError extends Error {
  constructor(issues, totalCount = issues.length, options) {
    super(formatCssParseIssues(issues, totalCount), options);
    this.name = "CssParseError";
    this.issues = issues;
    this.totalCount = totalCount;
    this.line = issues[0]?.line ?? 1;
    this.column = issues[0]?.column ?? 1;
  }
}
