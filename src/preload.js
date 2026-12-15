const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("saudplay", {
  getCatalog: () => ipcRenderer.invoke("catalog:get"),
  getLibrary: () => ipcRenderer.invoke("library:get"),
  installGame: game => ipcRenderer.invoke("game:install", game),
  launchGame: id => ipcRenderer.invoke("game:launch", id),
  uninstallGame: id => ipcRenderer.invoke("game:uninstall", id),
  openLink: url => ipcRenderer.invoke("link:open", url),
  onDownloadProgress: callback => ipcRenderer.on("download-progress", (_e, data) => callback(data)),
  onDownloadStatus: callback => ipcRenderer.on("download-status", (_e, data) => callback(data))
});
