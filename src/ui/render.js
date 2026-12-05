import { CssParseError } from "../compiler.js";

export const getActiveBaseConfig = (state) => {
  if (state.activeBaseSource === "cached" && state.cachedBaseConfig !== null) {
    return {
      rawText: state.cachedBaseConfig.rawText,
      fileName: state.cachedBaseConfig.fileName,
    };
  }
  if (
    state.activeBaseSource === "uploaded" &&
    state.uploadedBaseConfig !== null
  ) {
    return {
      rawText: state.uploadedBaseConfig.rawText,
      fileName: state.uploadedBaseConfig.fileName,
    };
  }
  return null;
};

const formatActiveBaseLabel = (state) => {
  const activeBase = getActiveBaseConfig(state);
  if (state.activeBaseSource === "cached" && activeBase !== null) {
    return `Cached (${activeBase.fileName})`;
  }
  if (state.activeBaseSource === "uploaded" && activeBase !== null) {
    return `Uploaded (${activeBase.fileName})`;
  }
  return "Default";
};

export const setDownloadButtonState = (btnDownload, enabled) => {
  if (btnDownload === null) return;
  btnDownload.disabled = !enabled;
  btnDownload.classList.toggle("disabled", !enabled);
};

export const renderError = (els, err) => {
  setDownloadButtonState(els.btnDownload, false);
  if (els.statsPanel !== null) els.statsPanel.hidden = true;

  const message = err instanceof Error ? err.message : String(err);
  if (els.errorTitle !== null) {
    els.errorTitle.textContent =
      err instanceof CssParseError ? "CSS Syntax Error" : "Invalid Stylus JSON";
  }
  if (els.errorMessage !== null) {
    els.errorMessage.textContent = message;
  }
  if (els.errorPanel !== null) {
    els.errorPanel.hidden = false;
  }
};

export const renderSuccess = (els, state, name, result) => {
  if (els.errorPanel !== null) els.errorPanel.hidden = true;
  if (els.fileName !== null) els.fileName.textContent = name;
  if (els.fileStatus !== null) els.fileStatus.hidden = false;

  if (els.statsDomains !== null) {
    els.statsDomains.textContent = String(result.stats.domainCount);
  }
  if (els.statsHides !== null) {
    els.statsHides.textContent = String(result.stats.hideRuleCount);
  }
  if (els.statsStyles !== null) {
    els.statsStyles.textContent = String(result.stats.styleRuleCount);
  }
  if (els.statsBaseStatus !== null) {
    els.statsBaseStatus.textContent = formatActiveBaseLabel(state);
  }

  if (els.statsPanel !== null) els.statsPanel.hidden = false;
  setDownloadButtonState(els.btnDownload, true);
};

const renderSourceOption = (
  radio,
  label,
  textEl,
  { active, available, baseLabel, fileName },
) => {
  if (radio !== null) {
    radio.disabled = !available;
    radio.checked = active;
  }
  if (label !== null) {
    label.classList.toggle("disabled", !available);
    label.classList.toggle("active", active);
  }
  if (textEl !== null) {
    textEl.textContent =
      fileName === null ? baseLabel : `${baseLabel} (${fileName})`;
  }
};

const renderCachedBaseStatus = (els, cachedBaseConfig) => {
  if (els.baseFileStatus !== null) els.baseFileStatus.hidden = false;
  if (els.baseFileName !== null) {
    els.baseFileName.textContent = cachedBaseConfig.fileName;
  }
  if (els.baseFileBadge !== null) {
    els.baseFileBadge.textContent = "Cached";
    els.baseFileBadge.className = "file-badge badge-cached";
  }
  if (els.btnSaveCache !== null) els.btnSaveCache.hidden = true;
  if (els.btnClearBase !== null) {
    els.btnClearBase.textContent = "Clear Cache";
    els.btnClearBase.title = "Clear cached config from browser storage";
    els.btnClearBase.setAttribute(
      "aria-label",
      "Clear cached config from browser storage",
    );
  }
};

const renderUploadedBaseStatus = (
  els,
  cachedBaseConfig,
  uploadedBaseConfig,
) => {
  if (els.baseFileStatus !== null) els.baseFileStatus.hidden = false;
  if (els.baseFileName !== null) {
    els.baseFileName.textContent = uploadedBaseConfig.fileName;
  }
  if (els.baseFileBadge !== null) {
    els.baseFileBadge.textContent = "Uploaded";
    els.baseFileBadge.className = "file-badge badge-uploaded";
  }
  if (els.btnSaveCache !== null) {
    const isAlreadyCached =
      cachedBaseConfig !== null &&
      cachedBaseConfig.rawText === uploadedBaseConfig.rawText &&
      cachedBaseConfig.fileName === uploadedBaseConfig.fileName;
    els.btnSaveCache.hidden = isAlreadyCached;
  }
  if (els.btnClearBase !== null) {
    els.btnClearBase.textContent = "Remove";
    els.btnClearBase.title = "Remove uploaded config";
    els.btnClearBase.setAttribute("aria-label", "Remove uploaded config");
  }
};

export const renderBaseSourceUI = (els, state) => {
  if (els.radioDefault !== null) {
    els.radioDefault.checked = state.activeBaseSource === "default";
  }
  els.labelDefault?.classList.toggle(
    "active",
    state.activeBaseSource === "default",
  );

  renderSourceOption(els.radioCached, els.labelCached, els.textCached, {
    active: state.activeBaseSource === "cached",
    available: state.cachedBaseConfig !== null,
    baseLabel: "Cached",
    fileName: state.cachedBaseConfig?.fileName ?? null,
  });

  renderSourceOption(els.radioUploaded, els.labelUploaded, els.textUploaded, {
    active: state.activeBaseSource === "uploaded",
    available: state.uploadedBaseConfig !== null,
    baseLabel: "Uploaded",
    fileName: state.uploadedBaseConfig?.fileName ?? null,
  });

  if (state.activeBaseSource === "default") {
    if (els.baseFileStatus !== null) els.baseFileStatus.hidden = true;
  } else if (
    state.activeBaseSource === "cached" &&
    state.cachedBaseConfig !== null
  ) {
    renderCachedBaseStatus(els, state.cachedBaseConfig);
  } else if (
    state.activeBaseSource === "uploaded" &&
    state.uploadedBaseConfig !== null
  ) {
    renderUploadedBaseStatus(
      els,
      state.cachedBaseConfig,
      state.uploadedBaseConfig,
    );
  }

  if (
    els.statsBaseStatus !== null &&
    els.statsPanel !== null &&
    els.statsPanel.hidden === false
  ) {
    els.statsBaseStatus.textContent = formatActiveBaseLabel(state);
  }
};
