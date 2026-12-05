import assert from "node:assert/strict";
import { after, before, beforeEach, describe, it } from "node:test";
import { STORAGE_KEY_UBOL_BASE } from "../../src/storage.js";
import { createBrowserHarness } from "./harness.js";

const { harness, setup, reset, teardown } = createBrowserHarness();

const readStoredBaseConfig = (page) => {
  return page.evaluate((key) => {
    const raw = localStorage.getItem(key);
    return raw === null ? null : JSON.parse(raw);
  }, STORAGE_KEY_UBOL_BASE);
};

const seedCachedBaseConfig = async (page, fileName, payload) => {
  await page.evaluate(
    ({ key, value }) => {
      localStorage.setItem(key, value);
    },
    {
      key: STORAGE_KEY_UBOL_BASE,
      value: JSON.stringify({
        rawText: JSON.stringify(payload),
        fileName,
        savedAt: Date.now(),
      }),
    },
  );
  await page.reload();
};

const assertBaseStatus = async (page, sourceId, fileName, badge) => {
  assert.equal(await page.locator(sourceId).isChecked(), true);
  assert.equal(await page.locator("#base-file-name").textContent(), fileName);
  assert.equal(await page.locator("#base-file-badge").textContent(), badge);
};

const testUploadBaseWithCacheOverwrite = async () => {
  const { page } = harness;
  const baseJson = JSON.stringify({
    customFilters: [["custom.org", ["#banner"]]],
    sandboxFilters: [],
  });

  await page.locator("#base-file-input").setInputFiles({
    name: "my-ubol-settings.json",
    mimeType: "application/json",
    buffer: Buffer.from(baseJson, "utf8"),
  });

  await page.locator("#base-file-status").waitFor({ state: "visible" });
  await assertBaseStatus(
    page,
    "#source-uploaded",
    "my-ubol-settings.json",
    "Uploaded",
  );

  const stored = await readStoredBaseConfig(page);
  assert.notEqual(stored, null);
  assert.equal(stored.fileName, "my-ubol-settings.json");
  assert.equal(await page.locator("#source-cached").isDisabled(), false);
};

const uploadBaseFile = async (page, name, payload) => {
  await page.locator("#base-file-input").setInputFiles({
    name,
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(payload), "utf8"),
  });
  await page
    .locator("#base-file-name", { hasText: name })
    .waitFor({ state: "visible" });
};

const testUploadWithoutOverwriteAndSwitchSources = async () => {
  const { page } = harness;
  await seedCachedBaseConfig(page, "cached-initial.json", { cached: true });
  await assertBaseStatus(
    page,
    "#source-cached",
    "cached-initial.json",
    "Cached",
  );

  await page.locator("#overwrite-cache-checkbox").uncheck();
  await uploadBaseFile(page, "uploaded-new.json", { uploaded: true });
  await assertBaseStatus(
    page,
    "#source-uploaded",
    "uploaded-new.json",
    "Uploaded",
  );

  const storedBeforeSave = await readStoredBaseConfig(page);
  assert.equal(storedBeforeSave?.fileName, "cached-initial.json");

  await page.locator("#label-source-cached").click();
  await assertBaseStatus(
    page,
    "#source-cached",
    "cached-initial.json",
    "Cached",
  );

  await page.locator("#label-source-uploaded").click();
  await assertBaseStatus(
    page,
    "#source-uploaded",
    "uploaded-new.json",
    "Uploaded",
  );
  assert.equal(await page.locator("#btn-save-cache").isHidden(), false);

  await page.locator("#btn-save-cache").click();
  const storedAfterSave = await readStoredBaseConfig(page);
  assert.equal(storedAfterSave?.fileName, "uploaded-new.json");
  assert.equal(await page.locator("#btn-save-cache").isHidden(), true);
};

const testClearCachedConfig = async () => {
  const { page } = harness;
  await seedCachedBaseConfig(page, "to-be-cleared.json", { dummy: 1 });

  assert.equal(await page.locator("#source-cached").isChecked(), true);
  assert.equal(
    await page.locator("#btn-clear-base").textContent(),
    "Clear Cache",
  );

  await page.locator("#btn-clear-base").click();

  const cleared = await page.evaluate(
    (key) => localStorage.getItem(key),
    STORAGE_KEY_UBOL_BASE,
  );
  assert.equal(cleared, null);
  assert.equal(await page.locator("#source-default").isChecked(), true);
  assert.equal(await page.locator("#source-cached").isDisabled(), true);
  assert.equal(await page.locator("#base-file-status").isHidden(), true);
};

describe("stylus-to-ubol web interface - base config & cache", () => {
  before(setup);
  beforeEach(reset);
  after(teardown);

  it(
    "supports uploading base config with cache overwrite enabled",
    testUploadBaseWithCacheOverwrite,
  );
  it(
    "supports uploading base config without cache overwrite and switching between sources",
    testUploadWithoutOverwriteAndSwitchSources,
  );
  it(
    "clears cached config when Clear Cache button is clicked",
    testClearCachedConfig,
  );
});
