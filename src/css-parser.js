import { CssCursor } from "./css-parser/cursor.js";
import {
  CssParseError,
  formatCssParseIssues,
  MAX_CSS_ERRORS,
} from "./css-parser/error.js";
import { parseBlockBody } from "./css-parser/rules.js";
import { parseSelectorNode } from "./css-parser/text.js";

export {
  CssParseError,
  formatCssParseIssues,
  MAX_CSS_ERRORS,
  parseSelectorNode,
};

export const parseCss = (source, context) => {
  if (typeof source !== "string") {
    throw new TypeError("CSS source must be a string.");
  }
  const cursor = new CssCursor(source, context ?? {});
  const body = parseBlockBody(cursor, true);
  if (cursor.issues.length > 0) {
    throw new CssParseError(cursor.issues, cursor.totalIssues);
  }
  return {
    type: "StyleSheet",
    body,
  };
};
