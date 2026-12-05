import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildUboRules,
  serializeDeclaration,
  splitSelectorAndPseudoElement,
  ValidationError,
} from "../src/compiler.js";
import { parseCss } from "../src/css-parser.js";

const testSerializeWithoutImportant = () => {
  const ast = parseCss("div { color: red; }");
  assert.equal(ast.type, "StyleSheet");
  const rule = ast.body[0];
  assert.equal(rule?.type, "Rule");
  const decl = rule.declarations[0];
  assert.equal(decl?.type, "Declaration");
  assert.equal(serializeDeclaration(decl), "color:red");
};

const testSerializeWithImportant = () => {
  const ast = parseCss("div { color: red !important; }");
  assert.equal(ast.type, "StyleSheet");
  const rule = ast.body[0];
  assert.equal(rule?.type, "Rule");
  const decl = rule.declarations[0];
  assert.equal(decl?.type, "Declaration");
  assert.equal(serializeDeclaration(decl), "color:red !important");
};

const testSerializeInvalidNode = () => {
  assert.throws(() => serializeDeclaration(null), ValidationError);
  assert.throws(
    () => serializeDeclaration({ type: "Rule", property: "color" }),
    ValidationError,
  );
};

const testSplitStandardPseudoElement = () => {
  const ast = parseCss(".header::before { content: ''; }");
  assert.equal(ast.type, "StyleSheet");
  const rule = ast.body[0];
  assert.equal(rule?.type, "Rule");
  const sel = rule.selectors[0];
  assert.equal(sel?.type, "Selector");
  const { baseSelector, pseudoElement } = splitSelectorAndPseudoElement(sel);
  assert.equal(baseSelector, ".header");
  assert.equal(pseudoElement, "::before");
};

const testSplitLegacyPseudoElement = () => {
  const ast = parseCss(".btn:after { content: ''; }");
  assert.equal(ast.type, "StyleSheet");
  const rule = ast.body[0];
  assert.equal(rule?.type, "Rule");
  const sel = rule.selectors[0];
  assert.equal(sel?.type, "Selector");
  const { baseSelector, pseudoElement } = splitSelectorAndPseudoElement(sel);
  assert.equal(baseSelector, ".btn");
  assert.equal(pseudoElement, ":after");
};

const testSplitInvalidSelectorNode = () => {
  assert.throws(() => splitSelectorAndPseudoElement(null), ValidationError);
  assert.throws(
    () => splitSelectorAndPseudoElement({ type: "Selector", raw: 123 }),
    ValidationError,
  );
};

const testRouteDisplayNone = () => {
  const config = buildUboRules([
    { domain: "example.com", code: ".ad { display: none !important; }" },
  ]);
  assert.deepEqual(config.customFilters, [["example.com", [".ad"]]]);
  assert.deepEqual(config.sandboxFilters, []);
};

const testRouteSandboxStyles = () => {
  const config = buildUboRules([
    {
      domain: "example.com",
      code: ".header { background-color: #333 !important; }",
    },
  ]);
  assert.deepEqual(config.customFilters, []);
  assert.deepEqual(config.sandboxFilters, [
    "example.com##.header:style(background-color:#333 !important)",
  ]);
};

const testMatchesMediaRules = () => {
  const config = buildUboRules([
    {
      domain: "example.com",
      code: "@media (max-width: 768px) { .sidebar { opacity: 0; } }",
    },
  ]);
  assert.deepEqual(config.sandboxFilters, [
    "example.com##.sidebar:matches-media((max-width:768px)):style(opacity:0)",
  ]);
};

const testPointerCoarseDisplayNone = () => {
  const config = buildUboRules([
    {
      domain: "example.com",
      code: "@media (pointer: coarse) { .banner { display: none !important; } }",
    },
  ]);
  assert.deepEqual(config.customFilters, []);
  assert.deepEqual(config.sandboxFilters, [
    "example.com##.banner:matches-media((pointer:coarse)):style(display:none !important)",
  ]);
};

const testOmitMatchesMediaOnPseudoElement = () => {
  const config = buildUboRules([
    {
      domain: "example.com",
      code: "@media (min-width: 1024px) { .nav::before { content: '>'; } }",
    },
  ]);
  assert.deepEqual(config.sandboxFilters, [
    "example.com##.nav::before:style(content:'>')",
  ]);
};

const testBuildUboRulesValidation = () => {
  assert.throws(() => buildUboRules("not-an-array"), ValidationError);
  assert.throws(
    () => buildUboRules([{ domain: 123, code: "" }]),
    ValidationError,
  );
  assert.throws(
    () =>
      buildUboRules(
        [{ domain: "example.com", code: "" }],
        ["invalid-array-base"],
      ),
    ValidationError,
  );
};

describe("Compiler Engine - Rule Synthesis", () => {
  describe("serializeDeclaration", () => {
    it(
      "serializes declaration without !important when not present",
      testSerializeWithoutImportant,
    );
    it(
      "serializes declaration with !important when present",
      testSerializeWithImportant,
    );
    it(
      "throws ValidationError on invalid declaration node",
      testSerializeInvalidNode,
    );
  });

  describe("splitSelectorAndPseudoElement", () => {
    it(
      "splits standard pseudo-elements from base selector",
      testSplitStandardPseudoElement,
    );
    it(
      "splits single-colon pseudo-classes acting as pseudo-elements",
      testSplitLegacyPseudoElement,
    );
    it(
      "throws ValidationError on invalid selector node",
      testSplitInvalidSelectorNode,
    );
  });

  describe("buildUboRules", () => {
    it("routes display:none !important to customFilters", testRouteDisplayNone);
    it("routes other declarations to sandboxFilters", testRouteSandboxStyles);
    it("appends :matches-media for rules inside @media", testMatchesMediaRules);
    it(
      "keeps display:none under pointer:coarse inside sandboxFilters",
      testPointerCoarseDisplayNone,
    );
    it(
      "omits :matches-media when pseudo-element is present",
      testOmitMatchesMediaOnPseudoElement,
    );
    it(
      "throws ValidationError on invalid rules or baseConfig types",
      testBuildUboRulesValidation,
    );
  });
});
