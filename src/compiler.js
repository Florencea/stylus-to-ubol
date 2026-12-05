import {
  buildUboRules,
  parseStylusRulesFromJson,
  serializeDeclaration,
  splitSelectorAndPseudoElement,
} from "./compiler/rules.js";
import { CssParseError } from "./css-parser.js";
import {
  parseRawText,
  parseUbolConfig,
  safeParseBaseConfigObject,
  ValidationError,
} from "./validate.js";

export {
  buildUboRules,
  CssParseError,
  serializeDeclaration,
  splitSelectorAndPseudoElement,
  ValidationError,
};

const addSandboxDomains = (domainPart, domainSet) => {
  for (const token of domainPart.split(",")) {
    const trimmed = token.trim();
    if (trimmed.length > 0) {
      domainSet.add(trimmed);
    }
  }
};

export const computeConfigStats = (config) => {
  const validatedConfig = parseUbolConfig(config);
  const domainSet = new Set();
  let hideRuleCount = 0;

  for (const [domain, selectors] of validatedConfig.customFilters) {
    const trimmed = domain.trim();
    if (trimmed.length > 0) {
      domainSet.add(trimmed);
    }
    hideRuleCount += selectors.length;
  }

  for (const rule of validatedConfig.sandboxFilters) {
    const hashIdx = rule.indexOf("##");
    if (hashIdx === -1) continue;
    const domainPart = rule.slice(0, hashIdx).trim();
    if (domainPart.length > 0) {
      addSandboxDomains(domainPart, domainSet);
    }
  }

  return {
    domainCount: domainSet.size,
    hideRuleCount,
    styleRuleCount: validatedConfig.sandboxFilters.length,
  };
};

export const parseUbolBaseConfig = (rawBaseText) => {
  const validatedText = parseRawText(rawBaseText);
  const trimmed = validatedText.trim();
  if (trimmed.length === 0) {
    throw new Error("Uploaded uBlock config file is empty.");
  }

  let parsed;
  try {
    parsed = JSON.parse(trimmed);
  } catch (err) {
    throw new Error(
      `Failed to parse uBlock config JSON: ${err instanceof Error ? err.message : String(err)}`,
      { cause: err },
    );
  }

  const parseResult = safeParseBaseConfigObject(parsed);
  if (!parseResult.success) {
    throw new Error(
      "Invalid uBlock config JSON: Expected a JSON object configuration.",
    );
  }

  return parseResult.data;
};

const parseStylusJsonText = (rawText) => {
  const validatedText = parseRawText(rawText);
  const trimmed = validatedText.trim();
  if (trimmed.length === 0) {
    throw new Error("Uploaded file is empty.");
  }

  try {
    return JSON.parse(trimmed);
  } catch (err) {
    throw new Error(
      `Failed to parse JSON: ${err instanceof Error ? err.message : String(err)}`,
      { cause: err },
    );
  }
};

const resolveBaseConfigInput = (baseConfigInput) => {
  if (typeof baseConfigInput === "string") {
    const baseTrimmed = baseConfigInput.trim();
    return baseTrimmed.length > 0 ? parseUbolBaseConfig(baseTrimmed) : null;
  }
  if (baseConfigInput === undefined || baseConfigInput === null) {
    return null;
  }
  const baseResult = safeParseBaseConfigObject(baseConfigInput);
  if (!baseResult.success) {
    throw new Error(
      "Invalid uBlock config JSON: Expected a JSON object configuration.",
    );
  }
  return baseResult.data;
};

export const compileStylus = (rawText, baseConfigInput) => {
  const parsed = parseStylusJsonText(rawText);

  let rules;
  try {
    rules = parseStylusRulesFromJson(parsed);
  } catch (err) {
    throw new Error(
      `Invalid Stylus JSON: ${err instanceof Error ? err.message : String(err)}`,
      { cause: err },
    );
  }

  if (rules.length === 0) {
    throw new Error(
      "Invalid Stylus JSON: No styles or code sections found in the uploaded file.",
    );
  }

  const resolvedBaseConfig = resolveBaseConfigInput(baseConfigInput);
  const config = buildUboRules(rules, resolvedBaseConfig);
  const stats = computeConfigStats(config);

  return { config, stats };
};
