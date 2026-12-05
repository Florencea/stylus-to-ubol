import assert from "node:assert/strict";
import { after, before, beforeEach, describe, it } from "node:test";
import { createBrowserHarness } from "./harness.js";

const { harness, setup, reset, teardown } = createBrowserHarness();

const testInitialUiRender = async () => {
  const { page, pageErrors, consoleErrors, failedResponses } = harness;
  assert.deepEqual(pageErrors, []);
  assert.deepEqual(consoleErrors, []);
  assert.deepEqual(failedResponses, []);

  assert.equal(await page.locator("h1").textContent(), "stylus-to-ubol");
  assert.equal(await page.locator("#stylus-dropzone").count(), 1);
  assert.equal(await page.locator("#btn-upload-stylus").count(), 1);

  assert.equal(
    await page.locator('link[rel="stylesheet"][href="./style.css"]').count(),
    1,
  );

  assert.equal(await page.locator("#source-default").isChecked(), true);
  assert.equal(await page.locator("#source-cached").isDisabled(), true);
  assert.equal(await page.locator("#source-uploaded").isDisabled(), true);
  assert.equal(
    await page.locator("#overwrite-cache-checkbox").isChecked(),
    true,
  );
  assert.equal(await page.locator("#stats-panel").isHidden(), true);
  assert.equal(await page.locator("#error-panel").isHidden(), true);
  assert.equal(await page.locator("#btn-download").isDisabled(), true);
};

const testValidStylusConversion = async () => {
  const { page } = harness;
  const validStylusData = JSON.stringify([
    { settings: {} },
    {
      id: 1,
      name: "Test Style",
      enabled: true,
      installDate: 123456,
      sections: [
        {
          domains: ["example.com"],
          code: `
            .desktop-sidebar { display: none !important; }
            .header { font-size: 16px !important; }
            @media (pointer: coarse) {
              .mobile-drawer { display: none !important; }
              .touch-item { padding: 12px !important; }
            }
          `,
        },
      ],
    },
  ]);

  await page.locator("#stylus-file-input").setInputFiles({
    name: "stylus.json",
    mimeType: "application/json",
    buffer: Buffer.from(validStylusData, "utf8"),
  });

  await page.locator("#stats-panel").waitFor({ state: "visible" });
  assert.equal(await page.locator("#file-status").isHidden(), false);
  assert.equal(await page.locator("#file-name").textContent(), "stylus.json");
  assert.equal(await page.locator("#error-panel").isHidden(), true);
  assert.equal(await page.locator("#stats-domains").textContent(), "1");
  assert.equal(await page.locator("#stats-hides").textContent(), "1");
  assert.equal(await page.locator("#stats-styles").textContent(), "3");
  assert.equal(
    await page.locator("#stats-base-status").textContent(),
    "Default",
  );
  assert.equal(await page.locator("#btn-download").isDisabled(), false);
};

const testInvalidStylusJsonError = async () => {
  const { page } = harness;
  const invalidJson = JSON.stringify({ invalid: "data without sections" });

  await page.locator("#stylus-file-input").setInputFiles({
    name: "invalid.json",
    mimeType: "application/json",
    buffer: Buffer.from(invalidJson, "utf8"),
  });

  await page.locator("#error-panel").waitFor({ state: "visible" });
  assert.equal(
    await page.locator("#error-title").textContent(),
    "Invalid Stylus JSON",
  );
  const errorText = await page.locator("#error-message").textContent();
  assert.match(errorText ?? "", /Invalid Stylus JSON/u);
  assert.equal(await page.locator("#stats-panel").isHidden(), true);
  assert.equal(await page.locator("#btn-download").isDisabled(), true);
};

const testCssSyntaxErrorDisplay = async () => {
  const { page } = harness;
  const brokenCssStylus = JSON.stringify([
    { settings: {} },
    {
      name: "Broken Style",
      sections: [
        {
          domains: ["example.com"],
          code: ".card {\n  color red;\n}",
        },
      ],
    },
  ]);

  await page.locator("#stylus-file-input").setInputFiles({
    name: "broken-css.json",
    mimeType: "application/json",
    buffer: Buffer.from(brokenCssStylus, "utf8"),
  });

  await page.locator("#error-panel").waitFor({ state: "visible" });
  assert.equal(
    await page.locator("#error-title").textContent(),
    "CSS Syntax Error",
  );
  const errorText = await page.locator("#error-message").textContent();
  assert.match(errorText ?? "", /style "Broken Style"/u);
  assert.match(errorText ?? "", /line 2, column 3/u);
  assert.equal(await page.locator("#stats-panel").isHidden(), true);
  assert.equal(await page.locator("#btn-download").isDisabled(), true);
};

describe("stylus-to-ubol web interface - conversion flows", () => {
  before(setup);
  beforeEach(reset);
  after(teardown);

  it(
    "renders initial UI elements cleanly with native ES modules and stylesheet",
    testInitialUiRender,
  );
  it(
    "converts valid stylus.json and displays statistics with active download button",
    testValidStylusConversion,
  );
  it(
    "displays error panel when invalid stylus JSON is uploaded",
    testInvalidStylusJsonError,
  );
  it(
    "displays CSS syntax error with style name and line number for unsupported CSS",
    testCssSyntaxErrorDisplay,
  );
});
