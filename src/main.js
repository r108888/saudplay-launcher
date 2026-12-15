const { app, BrowserWindow, ipcMain, shell } = require("electron");
const path = require("node:path");
const fs = require("node:fs");
const fsp = require("node:fs/promises");
const https = require("node:https");
const http = require("node:http");
const crypto = require("node:crypto");
const { spawn } = require("node:child_process");
const extract = require("extract-zip");

const CATALOG_URL = process.env.SAUDPLAY_CATALOG_URL || "";
let mainWindow;
const userData = () => app.getPath("userData");
const libraryDir = () => path.join(userData(), "games");
const stateFile = () => path.join(userData(), "library.json");

async function readState() {
  try { return JSON.parse(await fsp.readFile(stateFile(), "utf8")); }
  catch { return { installed: {} }; }
}
async function writeState(state) {
  await fsp.mkdir(userData(), { recursive: true });
  await fsp.writeFile(stateFile(), JSON.stringify(state, null, 2));
}
function send(channel, payload) {
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send(channel, payload);
}
function getUrl(url) {
  return new Promise((resolve, reject) => {
    const client = url.startsWith("https:") ? https : http;
    client.get(url, { headers: { "User-Agent": "SaudplayLauncher/0.1" } }, res => {
      if ([301, 302, 307, 308].includes(res.statusCode) && res.headers.location) {
        res.resume(); return resolve(getUrl(new URL(res.headers.location, url).toString()));
      }
      if (res.statusCode !== 200) { res.resume(); return reject(new Error(`HTTP ${res.statusCode} while fetching catalog`)); }
      let data = "";
      res.setEncoding("utf8");
      res.on("data", chunk => data += chunk);
      res.on("end", () => { try { resolve(JSON.parse(data)); } catch { reject(new Error("Catalog is not valid JSON")); } });
    }).on("error", reject);
  });
}
function downloadFile(url, destination, gameId) {
  return new Promise((resolve, reject) => {
    const client = url.startsWith("https:") ? https : http;
    const request = client.get(url, { headers: { "User-Agent": "SaudplayLauncher/0.1" } }, response => {
      if ([301, 302, 307, 308].includes(response.statusCode) && response.headers.location) {
        response.resume();
        return downloadFile(new URL(response.headers.location, url).toString(), destination, gameId).then(resolve, reject);
      }
      if (response.statusCode !== 200) { response.resume(); return reject(new Error(`Download failed: HTTP ${response.statusCode}`)); }
      const total = Number(response.headers["content-length"] || 0);
      let received = 0;
      const out = fs.createWriteStream(destination);
      response.on("data", chunk => {
        received += chunk.length;
        send("download-progress", { gameId, received, total, percent: total ? Math.round(received / total * 100) : null });
      });
      response.pipe(out);
      out.on("finish", () => out.close(resolve));
      out.on("error", reject);
    });
    request.on("error", reject);
  });
}
function safeGameId(id) {
  if (!/^[a-zA-Z0-9_-]{1,60}$/.test(id)) throw new Error("Invalid game ID");
  return id;
}

async function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1320, height: 850, minWidth: 980, minHeight: 650,
    backgroundColor: "#101318",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });
  await mainWindow.loadFile(path.join(__dirname, "../public/index.html"));
}
app.whenReady().then(createWindow);
app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });
app.on("activate", () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });

ipcMain.handle("catalog:get", async () => {
  if (!CATALOG_URL) return { games: [], message: "Add SAUDPLAY_CATALOG_URL to point to your hosted catalog.json." };
  const catalog = await getUrl(CATALOG_URL);
  if (!catalog || !Array.isArray(catalog.games)) throw new Error("Catalog must contain a games array");
  return catalog;
});
ipcMain.handle("library:get", async () => (await readState()).installed);

ipcMain.handle("game:install", async (_event, game) => {
  const id = safeGameId(game.id);
  if (!game.downloadUrl || !/^https?:\/\//i.test(game.downloadUrl)) throw new Error("Game needs a valid downloadUrl");
  if (!game.sha256 || !/^[a-f0-9]{64}$/i.test(game.sha256)) throw new Error("Game needs a SHA-256 checksum");
  const base = libraryDir();
  const target = path.join(base, id);
  const zipPath = path.join(base, `${id}.zip`);
  await fsp.mkdir(base, { recursive: true });
  try {
    send("download-status", { gameId: id, status: "downloading" });
    await downloadFile(game.downloadUrl, zipPath, id);
    const digest = crypto.createHash("sha256").update(await fsp.readFile(zipPath)).digest("hex");
    if (digest.toLowerCase() !== game.sha256.toLowerCase()) throw new Error("SHA-256 check failed. The downloaded file may be corrupted or tampered with.");
    send("download-status", { gameId: id, status: "installing" });
    await fsp.rm(target, { recursive: true, force: true });
    await fsp.mkdir(target, { recursive: true });
    await extract(zipPath, { dir: target });
    await fsp.rm(zipPath, { force: true });
    const state = await readState();
    state.installed[id] = { version: game.version, installDir: target, executable: game.executable, installedAt: new Date().toISOString() };
    await writeState(state);
    send("download-status", { gameId: id, status: "installed" });
    return { ok: true };
  } catch (error) {
    await fsp.rm(zipPath, { force: true }).catch(() => {});
    send("download-status", { gameId: id, status: "error", error: error.message });
    throw error;
  }
});

ipcMain.handle("game:launch", async (_event, id) => {
  safeGameId(id);
  const state = await readState();
  const item = state.installed[id];
  if (!item) throw new Error("Game is not installed");
  const executable = path.resolve(item.installDir, item.executable || "");
  const root = path.resolve(item.installDir) + path.sep;
  if (!executable.startsWith(root) || !fs.existsSync(executable)) throw new Error("Game executable was not found. Check the catalog executable path.");
  const child = spawn(executable, [], { cwd: item.installDir, detached: true, stdio: "ignore" });
  child.unref();
  return { ok: true };
});
ipcMain.handle("game:uninstall", async (_event, id) => {
  safeGameId(id);
  const state = await readState();
  const item = state.installed[id];
  if (item) await fsp.rm(item.installDir, { recursive: true, force: true });
  delete state.installed[id];
  await writeState(state);
  return { ok: true };
});
ipcMain.handle("link:open", async (_event, url) => {
  if (!/^https:\/\//i.test(url)) throw new Error("Only HTTPS links can be opened");
  await shell.openExternal(url);
});
