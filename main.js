// M MagicForge - Electron main process.
const { app, BrowserWindow, ipcMain, dialog, shell, Menu } = require('electron');
const path = require('path');
const fs = require('fs');
const { initUpdater } = require('./updater');

// Keep the data folder from before the rename (KEEP-OLD), so nobody loses their settings.
app.setPath('userData', path.join(app.getPath('appData'), 'Mondiro MagicForge')); // KEEP-OLD

// The node previews need WebGL2; don't let an old driver blocklist turn it off.
app.commandLine.appendSwitch('ignore-gpu-blocklist');

let win;

function createWindow() {
  win = new BrowserWindow({
    width: 1600,
    height: 960,
    minWidth: 1200,
    minHeight: 720,
    backgroundColor: '#16171b',
    title: 'M MagicForge',
    icon: path.join(__dirname, 'assets', 'icon.png'),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  Menu.setApplicationMenu(null);
  win.loadFile(path.join(__dirname, 'src', 'index.html'));
  initUpdater(win);
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type === 'keyDown' && input.key === 'F12') win.webContents.toggleDevTools();
  });
}

ipcMain.handle('choose-folder', async (_e, current) => {
  const r = await dialog.showOpenDialog(win, {
    title: 'Choose export folder',
    defaultPath: current || app.getPath('pictures'),
    properties: ['openDirectory', 'createDirectory'],
  });
  return r.canceled ? null : r.filePaths[0];
});

ipcMain.handle('write-file', async (_e, folder, name, data) => {
  await fs.promises.mkdir(folder, { recursive: true });
  await fs.promises.writeFile(path.join(folder, path.basename(name)), Buffer.from(data));
  return true;
});

ipcMain.handle('save-graph', async (_e, json, suggested) => {
  const r = await dialog.showSaveDialog(win, {
    title: 'Save MagicForge graph',
    defaultPath: suggested,
    filters: [{ name: 'MagicForge Graph', extensions: ['magicforge'] }],
  });
  if (r.canceled || !r.filePath) return null;
  await fs.promises.writeFile(r.filePath, json, 'utf8');
  return r.filePath;
});

ipcMain.handle('open-graph', async () => {
  const r = await dialog.showOpenDialog(win, {
    title: 'Open MagicForge graph',
    filters: [{ name: 'MagicForge Graph', extensions: ['magicforge', 'json'] }],
    properties: ['openFile'],
  });
  if (r.canceled || !r.filePaths[0]) return null;
  return { path: r.filePaths[0], text: await fs.promises.readFile(r.filePaths[0], 'utf8') };
});

ipcMain.handle('open-path', (_e, p) => shell.openPath(p));

app.whenReady().then(createWindow);
app.on('window-all-closed', () => app.quit());

// Mất shortcut trong Start Menu thì tạo lại khi mở app, để gõ tên trong Start là tìm ra.
// (Bộ cài không tạo lại shortcut khi cập nhật.) Chỉ chạy với bản đã cài, bỏ qua bản DEV / portable.
require('electron').app.whenReady().then(() => {
  const { app, shell } = require('electron'), fs = require('fs'), path = require('path');
  if (process.platform !== 'win32' || !app.isPackaged) return;
  try {
    const dir = path.dirname(process.execPath), name = 'M MagicForge.lnk';
    if (!fs.readdirSync(dir).some(f => /^uninstall .*\.exe$/i.test(f))) return;
    const menus = [app.getPath('appData'), process.env.ProgramData || 'C:\\ProgramData']
      .map(d => path.join(d, 'Microsoft', 'Windows', 'Start Menu', 'Programs'));
    const has = (d, deep) => {
      try { return fs.readdirSync(d, { withFileTypes: true }).some(e => e.isDirectory() ? deep && has(path.join(d, e.name), false) : e.name.toLowerCase() === name.toLowerCase()); } catch { return false; }
    };
    if (menus.some(d => has(d, true))) return;
    fs.mkdirSync(menus[0], { recursive: true });
    shell.writeShortcutLink(path.join(menus[0], name), 'create', { target: process.execPath, cwd: dir, appUserModelId: 'com.mondiro.magicforge' });
  } catch (e) { console.error('start menu shortcut:', e); }
});
