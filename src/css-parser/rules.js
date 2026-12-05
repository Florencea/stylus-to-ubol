import { parseDeclarations } from "./declarations.js";
import {
  IDENT_CHAR_PATTERN,
  isWhitespace,
  normalizeMediaPrelude,
  parseSelectorNode,
} from "./text.js";

const scanMediaPrelude = (cursor, startLoc) => {
  let rawPrelude = "";
  let parenDepth = 0;
  let openParenLoc = null;

  while (!cursor.eof()) {
    const ch = cursor.peek();
    if (ch === "/" && cursor.peek(1) === "*") {
      cursor.skipComment();
      rawPrelude += " ";
    } else if (ch === "'" || ch === '"') {
      rawPrelude += cursor.readString();
    } else if (ch === "(") {
      if (parenDepth === 0) openParenLoc = cursor.loc();
      parenDepth += 1;
      rawPrelude += cursor.advance();
    } else if (ch === ")") {
      if (parenDepth === 0) {
        cursor.reportError(
          "Unexpected ')' in '@media' condition.",
          cursor.loc(),
        );
      } else {
        parenDepth -= 1;
      }
      rawPrelude += cursor.advance();
    } else if (ch === "{" && parenDepth === 0) {
      break;
    } else if ((ch === ";" || ch === "}") && parenDepth === 0) {
      cursor.reportError(
        `Expected '{' to open '@media' block, found '${ch}'.`,
        cursor.loc(),
      );
      if (ch === ";") cursor.advance();
      return null;
    } else {
      rawPrelude += cursor.advance();
    }
  }

  if (parenDepth > 0) {
    cursor.reportError(
      "Unclosed '(' in '@media' condition.",
      openParenLoc ?? startLoc,
    );
  }
  return rawPrelude;
};

const stepSelectorDelimiter = (cursor, ch, state) => {
  if (ch === "(") {
    if (state.currentPart.trim().length === 0)
      state.currentPartLoc = cursor.loc();
    if (state.parenDepth === 0) state.openParenLoc = cursor.loc();
    state.parenDepth += 1;
    state.currentPart += cursor.advance();
    return true;
  }
  if (ch === ")") {
    if (state.parenDepth === 0) {
      cursor.reportError("Unexpected ')' in selector.", cursor.loc());
    } else {
      state.parenDepth -= 1;
    }
    state.currentPart += cursor.advance();
    return true;
  }
  if (ch === "[") {
    if (state.currentPart.trim().length === 0)
      state.currentPartLoc = cursor.loc();
    if (state.bracketDepth === 0) state.openBracketLoc = cursor.loc();
    state.bracketDepth += 1;
    state.currentPart += cursor.advance();
    return true;
  }
  if (ch === "]") {
    if (state.bracketDepth === 0) {
      cursor.reportError("Unexpected ']' in selector.", cursor.loc());
    } else {
      state.bracketDepth -= 1;
    }
    state.currentPart += cursor.advance();
    return true;
  }
  return false;
};

const stepSelectorScan = (cursor, state) => {
  const ch = cursor.peek();
  if (ch === "/" && cursor.peek(1) === "*") {
    cursor.skipComment();
    state.currentPart += " ";
    return "continue";
  }
  if (ch === "'" || ch === '"') {
    if (state.currentPart.trim().length === 0)
      state.currentPartLoc = cursor.loc();
    state.currentPart += cursor.readString();
    return "continue";
  }
  if (stepSelectorDelimiter(cursor, ch, state)) {
    return "continue";
  }
  if (state.parenDepth === 0 && state.bracketDepth === 0) {
    if (ch === ",") {
      state.selectorParts.push({
        text: state.currentPart,
        loc: state.currentPartLoc,
      });
      cursor.advance();
      state.currentPart = "";
      state.currentPartLoc = cursor.loc();
      return "continue";
    }
    if (ch === "{") return "brace";
    if (ch === ";" || ch === "}") {
      cursor.reportError(
        `Expected '{' after selector, found unexpected '${ch}'.`,
        cursor.loc(),
      );
      if (ch === ";") cursor.advance();
      return "abort";
    }
  }
  if (state.currentPart.trim().length === 0 && !isWhitespace(ch)) {
    state.currentPartLoc = cursor.loc();
  }
  state.currentPart += cursor.advance();
  return "continue";
};

const scanRuleSelectorParts = (cursor, ruleLoc) => {
  const state = {
    selectorParts: [],
    currentPart: "",
    currentPartLoc: cursor.loc(),
    parenDepth: 0,
    bracketDepth: 0,
    openParenLoc: null,
    openBracketLoc: null,
  };

  while (!cursor.eof()) {
    const action = stepSelectorScan(cursor, state);
    if (action === "brace") break;
    if (action === "abort") return null;
  }

  if (state.parenDepth > 0) {
    cursor.reportError(
      "Unclosed '(' in selector.",
      state.openParenLoc ?? ruleLoc,
    );
  }
  if (state.bracketDepth > 0) {
    cursor.reportError(
      "Unclosed '[' in selector.",
      state.openBracketLoc ?? ruleLoc,
    );
  }

  if (cursor.eof() || cursor.peek() !== "{") {
    cursor.reportError("Expected '{' to open style rule block.", ruleLoc);
    return null;
  }

  state.selectorParts.push({
    text: state.currentPart,
    loc: state.currentPartLoc,
  });
  return state.selectorParts;
};

const parseRule = (cursor) => {
  const ruleLoc = cursor.loc();
  const selectorParts = scanRuleSelectorParts(cursor, ruleLoc);
  if (selectorParts === null) return null;

  const selectors = [];
  for (const part of selectorParts) {
    const node = parseSelectorNode(part.text, part.loc);
    if (node.raw.length === 0) {
      cursor.reportError("Empty selector before '{' or ','.", part.loc);
    } else {
      selectors.push(node);
    }
  }

  const openBraceLoc = cursor.loc();
  // Consume opening '{'
  cursor.advance();
  const declarations = parseDeclarations(cursor, openBraceLoc);

  return {
    type: "Rule",
    selectors,
    declarations,
    loc: ruleLoc,
  };
};

const parseAtRule = (cursor, parseNestedBody) => {
  const startLoc = cursor.loc();
  // Consume '@'
  cursor.advance();

  let name = "";
  while (!cursor.eof() && IDENT_CHAR_PATTERN.test(cursor.peek())) {
    name += cursor.advance();
  }

  if (name.length === 0) {
    cursor.reportError("Expected at-rule name after '@'.", startLoc);
    cursor.skipUnsupportedAtRuleRemainder();
    return null;
  }

  if (name.toLowerCase() !== "media") {
    cursor.reportError(
      `Unsupported at-rule '@${name}'; only '@media' is supported.`,
      startLoc,
    );
    cursor.skipUnsupportedAtRuleRemainder();
    return null;
  }

  const rawPrelude = scanMediaPrelude(cursor, startLoc);
  if (rawPrelude === null) return null;

  if (cursor.eof() || cursor.peek() !== "{") {
    cursor.reportError("Expected '{' to open '@media' block.", startLoc);
    return null;
  }

  const prelude = normalizeMediaPrelude(rawPrelude);
  if (prelude.length === 0) {
    cursor.reportError("Empty '@media' condition is not allowed.", startLoc);
  }

  const openBraceLoc = cursor.loc();
  // Consume opening '{'
  cursor.advance();
  const body = parseNestedBody(cursor, false, openBraceLoc);

  return {
    type: "MediaRule",
    prelude,
    body,
    loc: startLoc,
  };
};

const reportUnclosedMedia = (cursor, isTopLevel, openBraceLoc) => {
  if (!isTopLevel && openBraceLoc !== null) {
    cursor.reportError(
      "Unclosed '@media' block '{' (missing '}').",
      openBraceLoc,
    );
  }
};

export const parseBlockBody = (cursor, isTopLevel, openBraceLoc = null) => {
  const body = [];

  while (!cursor.eof()) {
    cursor.skipWhitespaceAndComments();
    if (cursor.eof()) {
      reportUnclosedMedia(cursor, isTopLevel, openBraceLoc);
      return body;
    }

    const ch = cursor.peek();
    if (ch === "}") {
      if (isTopLevel) {
        cursor.reportError("Unexpected '}' at top level.", cursor.loc());
        cursor.advance();
        continue;
      }
      cursor.advance();
      return body;
    }

    const node =
      ch === "@" ? parseAtRule(cursor, parseBlockBody) : parseRule(cursor);
    if (node !== null) {
      body.push(node);
    }
  }

  reportUnclosedMedia(cursor, isTopLevel, openBraceLoc);
  return body;
};
