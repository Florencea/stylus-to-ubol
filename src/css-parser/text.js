const PSEUDO_ELEMENT_LEGACY_NAMES = new Set([
  "before",
  "after",
  "first-letter",
  "first-line",
]);

export const VALID_PROPERTY_PATTERN =
  /^(?:--[a-zA-Z0-9_-]+|-?[a-zA-Z][a-zA-Z0-9_-]*)$/u;
export const IDENT_CHAR_PATTERN = /[a-zA-Z0-9_-]/u;
export const IMPORTANT_SUFFIX_PATTERN = /^!\s*important$/iu;

export const isWhitespace = (ch) => {
  return ch === " " || ch === "\t" || ch === "\n" || ch === "\f";
};

const consumeQuotedChar = (raw, index, state) => {
  const ch = raw[index];
  state.out += ch;
  if (ch === "\\" && index + 1 < raw.length) {
    state.out += raw[index + 1];
    return index + 1;
  }
  if (ch === state.inQuote) {
    state.inQuote = null;
  }
  return index;
};

const shouldInsertMediaSpace = (state) => {
  return (
    state.pendingSpace &&
    state.out.length > 0 &&
    !state.out.endsWith("(") &&
    !(state.parenDepth > 0 && state.out.endsWith(":")) &&
    !state.out.endsWith(", ")
  );
};

const flushSpaceBeforeOpen = (state) => {
  if (state.pendingSpace && state.out.length > 0 && !state.out.endsWith("(")) {
    state.out += " ";
  }
  state.pendingSpace = false;
};

const stepMediaPreludeChar = (ch, state) => {
  if (ch === "'" || ch === '"') {
    flushSpaceBeforeOpen(state);
    state.inQuote = ch;
    state.out += ch;
    return;
  }
  if (isWhitespace(ch)) {
    state.pendingSpace = true;
    return;
  }
  if (ch === "(") {
    flushSpaceBeforeOpen(state);
    state.parenDepth += 1;
    state.out += "(";
    return;
  }
  if (ch === ")") {
    state.pendingSpace = false;
    if (state.parenDepth > 0) state.parenDepth -= 1;
    state.out += ")";
    return;
  }
  if (ch === ":" && state.parenDepth > 0) {
    state.pendingSpace = false;
    state.out += ":";
    return;
  }
  if (ch === ",") {
    state.pendingSpace = false;
    state.out += ", ";
    return;
  }
  if (shouldInsertMediaSpace(state)) {
    state.out += " ";
  }
  state.pendingSpace = false;
  state.out += ch;
};

export const normalizeMediaPrelude = (raw) => {
  const state = { out: "", inQuote: null, parenDepth: 0, pendingSpace: false };
  for (let i = 0; i < raw.length; i += 1) {
    if (state.inQuote === null) {
      stepMediaPreludeChar(raw[i], state);
    } else {
      i = consumeQuotedChar(raw, i, state);
    }
  }
  return state.out.trim();
};

const normalizeSelectorText = (raw) => {
  const state = { out: "", inQuote: null, pendingSpace: false };

  for (let i = 0; i < raw.length; i += 1) {
    if (state.inQuote !== null) {
      i = consumeQuotedChar(raw, i, state);
      continue;
    }

    const ch = raw[i];
    if (ch === "'" || ch === '"') {
      if (state.pendingSpace && state.out.length > 0) {
        state.out += " ";
      }
      state.pendingSpace = false;
      state.inQuote = ch;
      state.out += ch;
      continue;
    }

    if (isWhitespace(ch)) {
      state.pendingSpace = true;
      continue;
    }

    if (state.pendingSpace && state.out.length > 0) {
      state.out += " ";
    }
    state.pendingSpace = false;
    state.out += ch;
  }

  return state.out.trim();
};

const scanPseudoFunctionEnd = (normalized, startIndex) => {
  let tokenEnd = startIndex + 1;
  let fnDepth = 1;
  let fnQuote = null;

  while (tokenEnd < normalized.length && fnDepth > 0) {
    const ch = normalized[tokenEnd];
    if (fnQuote === null) {
      if (ch === "'" || ch === '"') {
        fnQuote = ch;
      } else if (ch === "(") {
        fnDepth += 1;
      } else if (ch === ")") {
        fnDepth -= 1;
      }
      tokenEnd += 1;
      continue;
    }

    if (ch === "\\" && tokenEnd + 1 < normalized.length) {
      tokenEnd += 2;
      continue;
    }
    if (ch === fnQuote) {
      fnQuote = null;
    }
    tokenEnd += 1;
  }

  return tokenEnd;
};

const tryMatchPseudoElement = (normalized, startIndex) => {
  const isDoubleColon = normalized[startIndex + 1] === ":";
  const nameStart = startIndex + (isDoubleColon ? 2 : 1);
  let nameEnd = nameStart;
  while (
    nameEnd < normalized.length &&
    IDENT_CHAR_PATTERN.test(normalized[nameEnd])
  ) {
    nameEnd += 1;
  }

  const pseudoName = normalized.slice(nameStart, nameEnd);
  const isPseudoElement =
    pseudoName.length > 0 &&
    (isDoubleColon ||
      PSEUDO_ELEMENT_LEGACY_NAMES.has(pseudoName.toLowerCase()));
  if (!isPseudoElement) return null;

  const tokenEnd =
    normalized[nameEnd] === "("
      ? scanPseudoFunctionEnd(normalized, nameEnd)
      : nameEnd;

  return {
    token: normalized.slice(startIndex, tokenEnd),
    nextIndex: tokenEnd,
  };
};

const updateSelectorDepth = (ch, state) => {
  if (ch === "'" || ch === '"') {
    state.inQuote = ch;
  } else if (ch === "(") {
    state.parenDepth += 1;
  } else if (ch === ")" && state.parenDepth > 0) {
    state.parenDepth -= 1;
  } else if (ch === "[") {
    state.bracketDepth += 1;
  } else if (ch === "]" && state.bracketDepth > 0) {
    state.bracketDepth -= 1;
  }
};

export const parseSelectorNode = (rawText, loc) => {
  const resolvedLoc = loc ?? { line: 1, column: 1 };
  const normalized = normalizeSelectorText(rawText);
  const state = {
    out: "",
    pseudoElement: "",
    parenDepth: 0,
    bracketDepth: 0,
    inQuote: null,
  };

  let i = 0;
  while (i < normalized.length) {
    if (state.inQuote !== null) {
      i = consumeQuotedChar(normalized, i, state) + 1;
      continue;
    }

    const ch = normalized[i];
    if (ch === ":" && state.parenDepth === 0 && state.bracketDepth === 0) {
      const matched = tryMatchPseudoElement(normalized, i);
      if (matched !== null) {
        state.pseudoElement = matched.token;
        i = matched.nextIndex;
        continue;
      }
    }

    updateSelectorDepth(ch, state);
    state.out += ch;
    i += 1;
  }

  return {
    type: "Selector",
    raw: normalized,
    baseSelector: state.out.trim(),
    pseudoElement: state.pseudoElement,
    loc: resolvedLoc,
  };
};
