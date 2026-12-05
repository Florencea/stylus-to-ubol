import { parseDownloadContent, parseDownloadFilename } from "../validate.js";

const queryInput = (selector) => {
  const el = document.querySelector(selector);
  return el instanceof HTMLInputElement ? el : null;
};

const queryButton = (selector) => {
  const el = document.querySelector(selector);
  return el instanceof HTMLButtonElement ? el : null;
};

export const triggerDownload = (filename, content) => {
  const validFilename = parseDownloadFilename(filename);
  const validContent = parseDownloadContent(content);

  const blob = new Blob([validContent], {
    type: "application/json;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = validFilename;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
};

export const getConverterElements = () => ({
  dropzone: document.querySelector("#stylus-dropzone"),
  fileInput: queryInput("#stylus-file-input"),
  uploadBtn: document.querySelector("#btn-upload-stylus"),
  fileStatus: document.querySelector("#file-status"),
  fileName: document.querySelector("#file-name"),

  radioDefault: queryInput("#source-default"),
  radioCached: queryInput("#source-cached"),
  radioUploaded: queryInput("#source-uploaded"),
  labelDefault: document.querySelector("#label-source-default"),
  labelCached: document.querySelector("#label-source-cached"),
  labelUploaded: document.querySelector("#label-source-uploaded"),
  textCached: document.querySelector("#text-source-cached"),
  textUploaded: document.querySelector("#text-source-uploaded"),

  baseDropzone: document.querySelector("#base-dropzone"),
  baseFileInput: queryInput("#base-file-input"),
  baseUploadBtn: document.querySelector("#btn-upload-base"),
  overwriteCacheCheckbox: queryInput("#overwrite-cache-checkbox"),

  baseFileStatus: document.querySelector("#base-file-status"),
  baseFileName: document.querySelector("#base-file-name"),
  baseFileBadge: document.querySelector("#base-file-badge"),
  btnSaveCache: queryButton("#btn-save-cache"),
  btnClearBase: queryButton("#btn-clear-base"),

  statsPanel: document.querySelector("#stats-panel"),
  statsDomains: document.querySelector("#stats-domains"),
  statsHides: document.querySelector("#stats-hides"),
  statsStyles: document.querySelector("#stats-styles"),
  statsBaseStatus: document.querySelector("#stats-base-status"),

  btnDownload: queryButton("#btn-download"),
  errorPanel: document.querySelector("#error-panel"),
  errorTitle: document.querySelector("#error-title"),
  errorMessage: document.querySelector("#error-message"),
});
