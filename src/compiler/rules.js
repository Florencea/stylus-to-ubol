import { CssParseError, MAX_CSS_ERRORS, parseCss } from "../css-parser.js";
import {
  parseBaseConfigObject,
  parseCssDeclarationNode,
  parseCssSelectorNode,
  parseStylusExport,
  parseStylusRules,
} from "../validate.js";

const DEFAULT_UBOL_VERSION = "2026.920.1710";

const loadStylusCSS = (styles) => {
  const rules = [];
  for (const item of styles) {
    const styleName =
      typeof item.name === "string" && item.name.trim().length > 0
        ? item.name.trim()
        : undefined;

    for (let secIdx = 0; secIdx < item.sections.length; secIdx += 1) {
      const { domains, code } = item.sections[secIdx];
      const sectionIndex = secIdx + 1;
      const meta =
        styleName === undefined
          ? { sectionIndex }
          : { styleName, sectionIndex };

      if (domains !== undefined && domains.length > 0) {
        for (const domain of domains) {
          rules.push({ domain, code, ...meta });
        }
      } else {
        rules.push({ domain: "*", code, ...meta });
      }
    }
  }
  return rules;
};

export const parseStylusRulesFromJson = (json) => {
  return loadStylusCSS(parseStylusExport(json));
};

const serializeDeclarationInternal = (declNode) => {
  const prop = declNode.property;
  const value = declNode.value.trim();
  return declNode.important
    ? `${prop}:${value} !important`
    : `${prop}:${value}`;
};

export const serializeDeclaration = (declNode) => {
  const validated = parseCssDeclarationNode(declNode);
  return serializeDeclarationInternal(validated);
};

const splitSelectorAndPseudoElementInternal = (selNode) => {
  return {
    baseSelector: selNode.baseSelector,
    pseudoElement: selNode.pseudoElement,
  };
};

export const splitSelectorAndPseudoElement = (selNode) => {
  const validated = parseCssSelectorNode(selNode);
  return splitSelectorAndPseudoElementInternal(validated);
};

const appendCustomFilter = (customFiltersMap, domain, rawSelector) => {
  let selectors = customFiltersMap.get(domain);
  if (selectors === undefined) {
    selectors = [];
    customFiltersMap.set(domain, selectors);
  }
  selectors.push(rawSelector);
};

const emitSelectorDeclarations = (
  selNode,
  declarations,
  mediaSuffix,
  domain,
  customFiltersMap,
  sandboxFilters,
) => {
  const { baseSelector, pseudoElement } =
    splitSelectorAndPseudoElementInternal(selNode);
  const rawSelector = selNode.raw;
  const effectiveMediaSuffix = pseudoElement === "" ? mediaSuffix : "";
  const proceduralSelector = `${baseSelector}${effectiveMediaSuffix}${pseudoElement}`;

  for (const declaration of declarations) {
    if (
      declaration === "display:none !important" &&
      !mediaSuffix.includes("pointer:coarse")
    ) {
      appendCustomFilter(customFiltersMap, domain, rawSelector);
    } else {
      sandboxFilters.push(
        `${domain}##${proceduralSelector}:style(${declaration})`,
      );
    }
  }
};

const emitRuleNode = (
  node,
  domain,
  mediaStack,
  customFiltersMap,
  sandboxFilters,
) => {
  if (node.declarations.length === 0) return;

  const declarations = node.declarations.map((decl) =>
    serializeDeclarationInternal(decl),
  );
  const mediaSuffix =
    mediaStack.length > 0 ? `:matches-media(${mediaStack.join(" and ")})` : "";

  for (const selNode of node.selectors) {
    emitSelectorDeclarations(
      selNode,
      declarations,
      mediaSuffix,
      domain,
      customFiltersMap,
      sandboxFilters,
    );
  }
};

const emitNodes = (
  nodes,
  domain,
  mediaStack,
  customFiltersMap,
  sandboxFilters,
) => {
  for (const node of nodes) {
    if (node.type === "MediaRule") {
      mediaStack.push(node.prelude);
      emitNodes(
        node.body,
        domain,
        mediaStack,
        customFiltersMap,
        sandboxFilters,
      );
      mediaStack.pop();
    } else if (node.type === "Rule") {
      emitRuleNode(node, domain, mediaStack, customFiltersMap, sandboxFilters);
    }
  }
};

const recordParseIssues = (issues, seenIssueKeys, collectedIssues) => {
  let addedCount = 0;
  for (const issue of issues) {
    const dedupeKey = `${issue.styleName ?? ""}|${issue.sectionIndex ?? ""}|${issue.line}|${issue.column}|${issue.message}`;
    if (seenIssueKeys.has(dedupeKey)) continue;
    seenIssueKeys.add(dedupeKey);
    addedCount += 1;
    if (collectedIssues.length < MAX_CSS_ERRORS) {
      collectedIssues.push(issue);
    }
  }
  return addedCount;
};

const buildResultConfig = (
  validatedBaseConfig,
  customFilters,
  sandboxFilters,
) => {
  if (validatedBaseConfig === null) {
    return {
      version: DEFAULT_UBOL_VERSION,
      filteringModes: {
        none: [],
        basic: [],
        optimal: ["all-urls"],
        complete: [],
      },
      customFilters,
      sandboxFilters,
    };
  }
  return {
    ...validatedBaseConfig,
    customFilters,
    sandboxFilters,
  };
};

export const buildUboRules = (rules, baseConfig) => {
  const validatedRules = parseStylusRules(rules);
  const validatedBaseConfig =
    baseConfig !== undefined && baseConfig !== null
      ? parseBaseConfigObject(baseConfig)
      : null;

  const sandboxFilters = [];
  const customFiltersMap = new Map();
  const collectedIssues = [];
  const seenIssueKeys = new Set();
  let totalIssueCount = 0;

  for (const rule of validatedRules) {
    const { domain, code, styleName, sectionIndex } = rule;
    try {
      const ast = parseCss(code, { domain, styleName, sectionIndex });
      if (collectedIssues.length === 0) {
        emitNodes(ast.body, domain, [], customFiltersMap, sandboxFilters);
      }
    } catch (err) {
      if (!(err instanceof CssParseError)) throw err;
      totalIssueCount += recordParseIssues(
        err.issues,
        seenIssueKeys,
        collectedIssues,
      );
    }
  }

  if (collectedIssues.length > 0) {
    throw new CssParseError(collectedIssues, totalIssueCount);
  }

  return buildResultConfig(
    validatedBaseConfig,
    Array.from(customFiltersMap),
    sandboxFilters,
  );
};
