import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import {
  clearStoredBaseConfig,
  getLocalStorage,
  isCacheAvailable,
  isLocalStorageAvailable,
  loadStoredBaseConfig,
  saveStoredBaseConfig,
  STORAGE_KEY_UBOL_BASE,
} from "../src/storage.js";
import { ValidationError } from "../src/validate.js";

class MemoryStorage {
  #store = new Map();

  get length() {
    return this.#store.size;
  }

  clear() {
    this.#store.clear();
  }

  getItem(key) {
    return this.#store.get(key) ?? null;
  }

  key(index) {
    return Array.from(this.#store.keys())[index] ?? null;
  }

  removeItem(key) {
    this.#store.delete(key);
  }

  setItem(key, value) {
    this.#store.set(key, value);
  }
}

let originalStorageDescriptor;

const installMemoryStorage = () => {
  originalStorageDescriptor = Object.getOwnPropertyDescriptor(
    globalThis,
    "localStorage",
  );
  Object.defineProperty(globalThis, "localStorage", {
    value: new MemoryStorage(),
    configurable: true,
    writable: true,
    enumerable: originalStorageDescriptor?.enumerable ?? false,
  });
};

const restoreOriginalStorage = () => {
  if (originalStorageDescriptor === undefined) {
    Reflect.deleteProperty(globalThis, "localStorage");
    return;
  }
  Object.defineProperty(globalThis, "localStorage", originalStorageDescriptor);
};

const testAvailability = () => {
  assert.equal(isLocalStorageAvailable(), true);
};

const testEmptyStorage = () => {
  assert.equal(loadStoredBaseConfig(), null);
  assert.equal(isCacheAvailable(), false);
};

const testSaveAndLoad = () => {
  const rawText = JSON.stringify({ customFilters: [] });
  const fileName = "test-ubol.json";

  const saved = saveStoredBaseConfig(rawText, fileName);
  assert.equal(saved, true);
  assert.equal(isCacheAvailable(), true);

  const loaded = loadStoredBaseConfig();
  assert.notEqual(loaded, null);
  assert.equal(loaded.rawText, rawText);
  assert.equal(loaded.fileName, fileName);
  assert.equal(typeof loaded.savedAt, "number");
};

const testInvalidSaveTypes = () => {
  assert.throws(() => saveStoredBaseConfig(123, "test.json"), ValidationError);
  assert.throws(() => saveStoredBaseConfig("{}", null), ValidationError);
};

const testClearStorage = () => {
  saveStoredBaseConfig("{}", "dummy.json");
  assert.equal(isCacheAvailable(), true);

  clearStoredBaseConfig();
  assert.equal(loadStoredBaseConfig(), null);
  assert.equal(isCacheAvailable(), false);
};

const testCorruptedJsonCleanup = () => {
  const storage = getLocalStorage();
  storage?.setItem(STORAGE_KEY_UBOL_BASE, "invalid json {");
  assert.equal(loadStoredBaseConfig(), null);
  assert.equal(storage?.getItem(STORAGE_KEY_UBOL_BASE), null);
};

const testInvalidSchemaCleanup = () => {
  const storage = getLocalStorage();
  storage?.setItem(STORAGE_KEY_UBOL_BASE, JSON.stringify({ wrongField: 123 }));
  assert.equal(loadStoredBaseConfig(), null);
  assert.equal(storage?.getItem(STORAGE_KEY_UBOL_BASE), null);
};

describe("Storage Service", () => {
  beforeEach(installMemoryStorage);
  afterEach(restoreOriginalStorage);

  it("checks localStorage availability accurately", testAvailability);
  it("returns null when no base config is stored", testEmptyStorage);
  it("saves and loads base config correctly", testSaveAndLoad);
  it(
    "throws ValidationError when saveStoredBaseConfig receives invalid types",
    testInvalidSaveTypes,
  );
  it("clears stored base config correctly", testClearStorage);
  it(
    "handles corrupted JSON in localStorage gracefully and cleans up",
    testCorruptedJsonCleanup,
  );
  it(
    "handles invalid schema shape in localStorage gracefully and cleans up",
    testInvalidSchemaCleanup,
  );
});
