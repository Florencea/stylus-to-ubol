import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  compileStylus,
  computeConfigStats,
  CssParseError,
  parseUbolBaseConfig,
  ValidationError,
} from "../src/compiler.js";

const testComputeConfigStats = () => {
  const config = {
    version: "2026.920.1710",
    filteringModes: {
      none: [],
      basic: [],
      optimal: ["all-urls"],
      complete: [],
    },
    customFilters: [
      ["example.com", [".ad1", ".ad2"]],
      ["foo.com", [".sidebar"]],
    ],
    sandboxFilters: [
      "example.com##.btn:style(color: red !important;)",
      "bar.com##.header:style(opacity: 0 !important;)",
    ],
  };

  const stats = computeConfigStats(config);
  assert.equal(stats.domainCount, 3);
  assert.equal(stats.hideRuleCount, 3);
  assert.equal(stats.styleRuleCount, 2);
};

const testComputeConfigStatsInvalid = () => {
  assert.throws(() => computeConfigStats(null), ValidationError);
  assert.throws(
    () => computeConfigStats({ customFilters: "invalid", sandboxFilters: [] }),
    ValidationError,
  );
};

const testParseBaseConfigInvalidType = () => {
  assert.throws(() => parseUbolBaseConfig(null), ValidationError);
  assert.throws(() => parseUbolBaseConfig(123), ValidationError);
};

const testParseBaseConfigNonObject = () => {
  assert.throws(
    () => parseUbolBaseConfig("[]"),
    /Expected a JSON object configuration/u,
  );
};

const testCompileStylusSuccess = () => {
  const rawStylus = JSON.stringify([
    { settings: {} },
    {
      id: 1,
      name: "My Style",
      enabled: true,
      installDate: 123456,
      sections: [
        {
          domains: ["site.com"],
          code: `
            .desktop-ad { display: none !important; }
            @media (pointer: coarse) {
              .mobile-ad { display: none !important; }
            }
          `,
        },
      ],
    },
  ]);

  const result = compileStylus(rawStylus);
  assert.ok(result.config);
  assert.equal(result.config.version, "2026.920.1710");
  assert.deepEqual(result.config.customFilters, [
    ["site.com", [".desktop-ad"]],
  ]);
  assert.deepEqual(result.config.sandboxFilters, [
    "site.com##.mobile-ad:matches-media((pointer:coarse)):style(display:none !important)",
  ]);
  assert.equal(result.stats.domainCount, 1);
  assert.equal(result.stats.hideRuleCount, 1);
  assert.equal(result.stats.styleRuleCount, 1);
};

const testCompileStylusCollectsCssErrors = () => {
  const brokenStylus = JSON.stringify([
    { settings: {} },
    {
      name: "Header Tweak",
      sections: [
        {
          domains: ["a.example", "b.example"],
          code: ".header {\n  color red;\n}",
        },
      ],
    },
    {
      name: "Animations",
      sections: [
        {
          domains: ["c.example"],
          code: "@keyframes spin {\n  from { opacity: 0; }\n}",
        },
      ],
    },
  ]);

  assert.throws(
    () => compileStylus(brokenStylus),
    (err) => {
      assert.ok(err instanceof CssParseError);
      // Multi-domain section error is deduplicated once, plus @keyframes error
      assert.equal(err.issues.length, 2);
      assert.match(err.message, /style "Header Tweak"/u);
      assert.match(err.message, /line 2, column 3/u);
      assert.match(err.message, /style "Animations"/u);
      assert.match(err.message, /@keyframes/u);
      return true;
    },
  );
};

const testCompileStylusMalformedOrEmpty = () => {
  assert.throws(() => compileStylus(""), /Uploaded file is empty/u);
  assert.throws(() => compileStylus("not a json"), /Failed to parse JSON/u);
};

const testCompileStylusInvalidStructure = () => {
  assert.throws(
    () => compileStylus(JSON.stringify([{ invalid: "data" }])),
    /Invalid Stylus JSON/u,
  );
};

const testCompileStylusInputContracts = () => {
  assert.throws(() => compileStylus(null), ValidationError);
  assert.throws(() => compileStylus(42), ValidationError);
  const validStylus = JSON.stringify([
    { sections: [{ domains: ["site.com"], code: ".a { color: red; }" }] },
  ]);
  assert.throws(
    () => compileStylus(validStylus, ["invalid-base"]),
    /Expected a JSON object configuration/u,
  );
};

describe("Compiler Engine - Pipeline & Stats", () => {
  describe("computeConfigStats", () => {
    it("computes stats accurately from UbolConfig", testComputeConfigStats);
    it(
      "throws ValidationError when config shape is invalid",
      testComputeConfigStatsInvalid,
    );
  });

  describe("parseUbolBaseConfig", () => {
    it(
      "throws ValidationError on non-string input",
      testParseBaseConfigInvalidType,
    );
    it("rejects non-object JSON base configs", testParseBaseConfigNonObject);
  });

  describe("compileStylus", () => {
    it(
      "converts Stylus JSON string and returns config with stats",
      testCompileStylusSuccess,
    );
    it(
      "collects CSS parse errors across multiple styles with line numbers",
      testCompileStylusCollectsCssErrors,
    );
    it(
      "throws clear error on malformed JSON or empty text",
      testCompileStylusMalformedOrEmpty,
    );
    it(
      "throws clear error on invalid structure without sections",
      testCompileStylusInvalidStructure,
    );
    it(
      "throws ValidationError on non-string rawText and rejects invalid baseConfigInput",
      testCompileStylusInputContracts,
    );
  });
});
