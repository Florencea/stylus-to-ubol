import {
  IMPORTANT_SUFFIX_PATTERN,
  isWhitespace,
  VALID_PROPERTY_PATTERN,
} from "./text.js";

const NESTED_RULE_ERROR =
  "Nested rule '{' inside declaration block is not supported; flatten selectors to top level.";

const flushPendingSpace = (state) => {
  if (state.pendingSpace && state.raw.length > 0) {
    state.raw += " ";
  }
  state.pendingSpace = false;
};

const handleDelimiterChar = (cursor, ch, state) => {
  if (ch === "(") {
    flushPendingSpace(state);
    if (state.parenDepth === 0) state.openParenLoc = cursor.loc();
    state.parenDepth += 1;
    state.raw += cursor.advance();
    return true;
  }
  if (ch === ")") {
    state.pendingSpace = false;
    if (state.parenDepth === 0) {
      cursor.reportError("Unexpected ')' in declaration value.", cursor.loc());
    } else {
      state.parenDepth -= 1;
    }
    state.raw += cursor.advance();
    return true;
  }
  if (ch === "[") {
    flushPendingSpace(state);
    if (state.bracketDepth === 0) state.openBracketLoc = cursor.loc();
    state.bracketDepth += 1;
    state.raw += cursor.advance();
    return true;
  }
  if (ch === "]") {
    state.pendingSpace = false;
    if (state.bracketDepth === 0) {
      cursor.reportError("Unexpected ']' in declaration value.", cursor.loc());
    } else {
      state.bracketDepth -= 1;
    }
    state.raw += cursor.advance();
    return true;
  }
  return false;
};

const handleTopLevelValueChar = (cursor, ch, state) => {
  if (ch === ";") {
    cursor.advance();
    return "done";
  }
  if (ch === "}") {
    return "done";
  }
  if (ch === "{") {
    return "nested";
  }
  if (ch === "!") {
    flushPendingSpace(state);
    state.lastTopLevelBangIndex = state.raw.length;
    state.raw += cursor.advance();
    return "continue";
  }
  return "none";
};

const finalizeDeclarationValue = (cursor, declLoc, state) => {
  if (state.parenDepth > 0) {
    cursor.reportError(
      "Unclosed '(' in declaration value.",
      state.openParenLoc ?? declLoc,
    );
  }
  if (state.bracketDepth > 0) {
    cursor.reportError(
      "Unclosed '[' in declaration value.",
      state.openBracketLoc ?? declLoc,
    );
  }

  let value = state.raw.trim();
  let important = false;

  if (state.lastTopLevelBangIndex !== -1) {
    const suffix = value.slice(state.lastTopLevelBangIndex);
    if (IMPORTANT_SUFFIX_PATTERN.test(suffix)) {
      important = true;
      value = value.slice(0, state.lastTopLevelBangIndex).trim();
    }
  }

  return { value, important, nestedBraceLoc: null };
};

const stepDeclarationValue = (cursor, state) => {
  const ch = cursor.peek();
  if (ch === "/" && cursor.peek(1) === "*") {
    cursor.skipComment();
    state.pendingSpace = true;
    return "continue";
  }
  if (ch === "'" || ch === '"') {
    flushPendingSpace(state);
    state.raw += cursor.readString();
    return "continue";
  }
  if (cursor.isUrlFunctionStart()) {
    flushPendingSpace(state);
    state.raw += cursor.readUrlFunction();
    return "continue";
  }
  if (isWhitespace(ch)) {
    cursor.advance();
    state.pendingSpace = true;
    return "continue";
  }
  if (handleDelimiterChar(cursor, ch, state)) {
    return "continue";
  }
  if (state.parenDepth === 0 && state.bracketDepth === 0) {
    const action = handleTopLevelValueChar(cursor, ch, state);
    if (action !== "none") return action;
  }
  flushPendingSpace(state);
  state.raw += cursor.advance();
  return "continue";
};

const readDeclarationValue = (cursor, declLoc) => {
  const state = {
    raw: "",
    parenDepth: 0,
    bracketDepth: 0,
    openParenLoc: null,
    openBracketLoc: null,
    lastTopLevelBangIndex: -1,
    pendingSpace: false,
  };

  while (!cursor.eof()) {
    const action = stepDeclarationValue(cursor, state);
    if (action === "done") break;
    if (action === "nested") {
      return { value: "", important: false, nestedBraceLoc: cursor.loc() };
    }
  }

  return finalizeDeclarationValue(cursor, declLoc, state);
};

const scanPropertyHeader = (cursor) => {
  let rawProp = "";
  let foundColon = false;
  let foundNestedBrace = false;

  while (!cursor.eof()) {
    const ch = cursor.peek();
    if (ch === "/" && cursor.peek(1) === "*") {
      cursor.skipComment();
    } else if (ch === ":") {
      cursor.advance();
      foundColon = true;
      break;
    } else if (ch === "{") {
      foundNestedBrace = true;
      break;
    } else if (ch === ";" || ch === "}") {
      break;
    } else if (ch === "'" || ch === '"') {
      rawProp += cursor.readString();
    } else {
      rawProp += cursor.advance();
    }
  }

  return { property: rawProp.trim(), foundColon, foundNestedBrace };
};

const reportInvalidProperty = (cursor, property, declLoc) => {
  // Check ahead for '{' in case this is a nested selector such as '&:hover { ... }'
  const valueScan = readDeclarationValue(cursor, declLoc);
  if (valueScan.nestedBraceLoc === null) {
    cursor.reportError(`Invalid CSS property name '${property}'.`, declLoc);
    return;
  }
  cursor.reportError(NESTED_RULE_ERROR, valueScan.nestedBraceLoc);
  cursor.skipBalancedBlock();
};

const parseSingleDeclaration = (cursor, declLoc) => {
  const { property, foundColon, foundNestedBrace } = scanPropertyHeader(cursor);

  if (foundNestedBrace) {
    cursor.reportError(NESTED_RULE_ERROR, cursor.loc());
    cursor.skipBalancedBlock();
    return null;
  }

  if (!foundColon) {
    cursor.reportError(
      `Expected ':' after property '${property || "(empty)"}'.`,
      declLoc,
    );
    if (cursor.peek() === ";") cursor.advance();
    return null;
  }

  if (property.length === 0) {
    cursor.reportError("Missing CSS property name before ':'.", declLoc);
  } else if (!VALID_PROPERTY_PATTERN.test(property)) {
    reportInvalidProperty(cursor, property, declLoc);
    return null;
  }

  const valueScan = readDeclarationValue(cursor, declLoc);
  if (valueScan.nestedBraceLoc !== null) {
    cursor.reportError(NESTED_RULE_ERROR, valueScan.nestedBraceLoc);
    cursor.skipBalancedBlock();
    return null;
  }

  if (property.length === 0) return null;

  if (valueScan.value.length === 0) {
    cursor.reportError(
      `Missing value for CSS property '${property}'.`,
      declLoc,
    );
    return null;
  }

  return {
    type: "Declaration",
    property,
    value: valueScan.value,
    important: valueScan.important,
    loc: declLoc,
  };
};

export const parseDeclarations = (cursor, openBraceLoc) => {
  const declarations = [];

  while (!cursor.eof()) {
    cursor.skipWhitespaceAndComments();
    if (cursor.eof()) {
      cursor.reportError(
        "Unclosed rule block '{' (missing '}').",
        openBraceLoc,
      );
      return declarations;
    }

    const ch = cursor.peek();
    if (ch === "}") {
      cursor.advance();
      return declarations;
    }
    if (ch === ";") {
      cursor.advance();
      continue;
    }

    const declLoc = cursor.loc();
    if (ch === "@") {
      cursor.reportError(
        "Nested at-rule inside declaration block is not supported; move '@media' outside the style rule.",
        declLoc,
      );
      cursor.skipUnsupportedAtRuleRemainder();
      continue;
    }

    const declaration = parseSingleDeclaration(cursor, declLoc);
    if (declaration !== null) {
      declarations.push(declaration);
    }
  }

  cursor.reportError("Unclosed rule block '{' (missing '}').", openBraceLoc);
  return declarations;
};
