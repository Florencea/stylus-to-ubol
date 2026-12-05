import path from "node:path";
import { chromium } from "playwright";
import { startStaticServer } from "../../scripts/serve.js";

const ROOT_DIR = path.resolve(import.meta.dirname, "../..");
const SRC_DIR = path.join(ROOT_DIR, "src");

const attachPageMonitors = (harness) => {
  harness.page.on("pageerror", (err) => {
    harness.pageErrors.push(err.message);
  });
  harness.page.on("console", (msg) => {
    if (msg.type() === "error") {
      harness.consoleErrors.push(msg.text());
    }
  });
  harness.page.on("response", (res) => {
    if (res.status() >= 400) {
      harness.failedResponses.push(`${res.status()} ${res.url()}`);
    }
  });
};

export const createBrowserHarness = () => {
  const harness = {
    server: null,
    browser: null,
    context: null,
    page: null,
    pageErrors: [],
    consoleErrors: [],
    failedResponses: [],
  };

  const setup = async () => {
    harness.server = await startStaticServer({ rootDir: SRC_DIR, port: 0 });
    harness.browser = await chromium.launch({ headless: true });
    harness.context = await harness.browser.newContext();
    harness.page = await harness.context.newPage();
    attachPageMonitors(harness);
  };

  const reset = async () => {
    harness.pageErrors = [];
    harness.consoleErrors = [];
    harness.failedResponses = [];
    await harness.page.goto(harness.server.url);
    await harness.page.evaluate(() => {
      localStorage.clear();
    });
    await harness.page.reload();
  };

  const teardown = async () => {
    await harness.context?.close();
    await harness.browser?.close();
    await harness.server?.close();
  };

  return { harness, setup, reset, teardown };
};
