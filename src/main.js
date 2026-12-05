import { compileStylus, parseUbolBaseConfig } from "./compiler.js";
import {
  clearStoredBaseConfig,
  loadStoredBaseConfig,
  saveStoredBaseConfig,
} from "./storage.js";
import { getConverterElements, triggerDownload } from "./ui/dom.js";
import {
  getActiveBaseConfig,
  renderBaseSourceUI,
  renderError,
  renderSuccess,
  setDownloadButtonState,
} from "./ui/render.js";
import { parseBaseSource } from "./validate.js";

export { triggerDownload };

const createInitialState = () => ({
  currentRawStylus: null,
  currentStylusName: null,
  cachedBaseConfig: null,
  uploadedBaseConfig: null,
  activeBaseSource: "default",
  currentConfig: null,
});

const bindFileDropzone = ({ dropzone, uploadBtn, fileInput, onFile }) => {
  uploadBtn?.addEventListener("click", (e) => {
    e.stopPropagation();
    fileInput?.click();
  });

  dropzone?.addEventListener("click", () => {
    fileInput?.click();
  });

  dropzone?.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      fileInput?.click();
    }
  });

  dropzone?.addEventListener("dragover", (e) => {
    e.preventDefault();
    dropzone.classList.add("dragover");
  });

  dropzone?.addEventListener("dragleave", () => {
    dropzone.classList.remove("dragover");
  });

  dropzone?.addEventListener("drop", (e) => {
    e.preventDefault();
    dropzone.classList.remove("dragover");
    const file = e.dataTransfer?.files[0];
    if (file !== undefined) {
      void onFile(file);
    }
  });

  fileInput?.addEventListener("change", () => {
    const file = fileInput.files?.[0];
    if (file !== undefined) {
      void onFile(file);
    }
    fileInput.value = "";
  });
};

const bindSourceControls = (els, setBaseSource) => {
  els.radioDefault?.addEventListener("change", () => {
    if (els.radioDefault.checked) setBaseSource("default");
  });
  els.radioCached?.addEventListener("change", () => {
    if (els.radioCached.checked) setBaseSource("cached");
  });
  els.radioUploaded?.addEventListener("change", () => {
    if (els.radioUploaded.checked) setBaseSource("uploaded");
  });

  els.labelDefault?.addEventListener("click", () => {
    setBaseSource("default");
  });
  els.labelCached?.addEventListener("click", () => {
    setBaseSource("cached");
  });
  els.labelUploaded?.addEventListener("click", () => {
    setBaseSource("uploaded");
  });
};

const bindActionButtons = (els, state, clearBaseConfig) => {
  els.btnSaveCache?.addEventListener("click", (e) => {
    e.stopPropagation();
    if (state.uploadedBaseConfig === null) return;
    saveStoredBaseConfig(
      state.uploadedBaseConfig.rawText,
      state.uploadedBaseConfig.fileName,
    );
    state.cachedBaseConfig = {
      rawText: state.uploadedBaseConfig.rawText,
      fileName: state.uploadedBaseConfig.fileName,
      savedAt: Date.now(),
    };
    renderBaseSourceUI(els, state);
  });

  els.btnClearBase?.addEventListener("click", (e) => {
    e.stopPropagation();
    clearBaseConfig();
  });

  els.btnDownload?.addEventListener("click", () => {
    if (state.currentConfig === null) return;
    const jsonStr = JSON.stringify(state.currentConfig, null, 2);
    triggerDownload("my-ubol-settings.json", jsonStr);
  });
};

const hydrateCachedBaseConfig = (state) => {
  const stored = loadStoredBaseConfig();
  if (stored === null) {
    state.activeBaseSource = "default";
    return;
  }
  try {
    parseUbolBaseConfig(stored.rawText);
    state.cachedBaseConfig = stored;
    state.activeBaseSource = "cached";
  } catch {
    clearStoredBaseConfig();
    state.cachedBaseConfig = null;
    state.activeBaseSource = "default";
  }
};

const handleCompileError = (els, state, err) => {
  state.currentConfig = null;
  renderError(els, err);
};

const recompileCurrentStylus = (els, state) => {
  if (state.currentRawStylus === null || state.currentStylusName === null) {
    state.currentConfig = null;
    setDownloadButtonState(els.btnDownload, false);
    if (els.statsPanel !== null) els.statsPanel.hidden = true;
    return;
  }

  const activeBase = getActiveBaseConfig(state);
  try {
    const result = compileStylus(
      state.currentRawStylus,
      activeBase?.rawText ?? null,
    );
    state.currentConfig = result.config;
    renderSuccess(els, state, state.currentStylusName, result);
  } catch (err) {
    handleCompileError(els, state, err);
  }
};

const createHandlers = (els, state) => {
  const handleError = (err) => handleCompileError(els, state, err);
  const recompile = () => recompileCurrentStylus(els, state);

  const setBaseSource = (source) => {
    const validSource = parseBaseSource(source);
    if (validSource === "cached" && state.cachedBaseConfig === null) return;
    if (validSource === "uploaded" && state.uploadedBaseConfig === null) return;

    state.activeBaseSource = validSource;
    renderBaseSourceUI(els, state);
    if (state.currentRawStylus !== null) recompile();
  };

  const processStylusFile = async (file) => {
    try {
      const rawText = await file.text();
      const activeBase = getActiveBaseConfig(state);
      const result = compileStylus(rawText, activeBase?.rawText ?? null);
      state.currentRawStylus = rawText;
      state.currentStylusName = file.name;
      state.currentConfig = result.config;
      renderSuccess(els, state, file.name, result);
    } catch (err) {
      handleError(err);
    }
  };

  return { handleError, recompile, setBaseSource, processStylusFile };
};

const createBaseConfigHandlers = (els, state, { handleError, recompile }) => {
  const processBaseConfigFile = async (file) => {
    try {
      const rawText = await file.text();
      parseUbolBaseConfig(rawText);

      state.uploadedBaseConfig = { rawText, fileName: file.name };
      state.activeBaseSource = "uploaded";

      if (els.overwriteCacheCheckbox?.checked ?? false) {
        saveStoredBaseConfig(rawText, file.name);
        state.cachedBaseConfig = {
          rawText,
          fileName: file.name,
          savedAt: Date.now(),
        };
      }

      renderBaseSourceUI(els, state);
      if (state.currentRawStylus !== null) recompile();
    } catch (err) {
      handleError(err);
    }
  };

  const clearBaseConfig = () => {
    if (state.activeBaseSource === "cached") {
      clearStoredBaseConfig();
      state.cachedBaseConfig = null;
      state.activeBaseSource =
        state.uploadedBaseConfig === null ? "default" : "uploaded";
    } else if (state.activeBaseSource === "uploaded") {
      state.uploadedBaseConfig = null;
      if (els.baseFileInput !== null) els.baseFileInput.value = "";
      state.activeBaseSource =
        state.cachedBaseConfig === null ? "default" : "cached";
    }

    renderBaseSourceUI(els, state);
    if (state.currentRawStylus !== null) recompile();
  };

  return { processBaseConfigFile, clearBaseConfig };
};

export const setupConverterApp = () => {
  const els = getConverterElements();
  const state = createInitialState();
  const handlers = createHandlers(els, state);
  const baseHandlers = createBaseConfigHandlers(els, state, handlers);

  bindSourceControls(els, handlers.setBaseSource);
  bindFileDropzone({
    dropzone: els.dropzone,
    uploadBtn: els.uploadBtn,
    fileInput: els.fileInput,
    onFile: handlers.processStylusFile,
  });
  bindFileDropzone({
    dropzone: els.baseDropzone,
    uploadBtn: els.baseUploadBtn,
    fileInput: els.baseFileInput,
    onFile: baseHandlers.processBaseConfigFile,
  });
  bindActionButtons(els, state, baseHandlers.clearBaseConfig);

  hydrateCachedBaseConfig(state);
  renderBaseSourceUI(els, state);
};

if (typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", setupConverterApp);
  } else {
    setupConverterApp();
  }
}
