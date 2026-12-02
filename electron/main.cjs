/**
 * Electron-обёртка: окно приложения, протокол models:// для офлайн-моделей Vosk,
 * доступ к микрофону и списку моделей через preload.
 */
const { app, BrowserWindow, protocol, net, session, ipcMain, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const fsp = require('fs/promises');
const { pathToFileURL } = require('url');

const DEV_URL = process.env.VITE_DEV_SERVER_URL || '';
const SCHEME = 'models';

/** Папка с моделями: в сборке — resources/assets/models, в разработке — public/models. */
function modelsDir() {
  return app.isPackaged
    ? path.join(process.resourcesPath, 'assets', 'models')
    : path.join(__dirname, '..', 'public', 'models');
}

if (!app.isPackaged && !DEV_URL) {
  // В разработке без Vite не запускаем — иначе окно покажет пустую страницу.
  if (!fs.existsSync(path.join(__dirname, '..', 'dist', 'index.html'))) {
    // eslint-disable-next-line no-console
    console.error('[substation] Нет dist/index.html — выполните `npm run build` или запустите `npm run desktop:dev`.');
  }
}

protocol.registerSchemesAsPrivileged([
  {
    scheme: SCHEME,
    privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true },
  },
]);

let mainWindow = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1480,
    height: 940,
    minWidth: 1100,
    minHeight: 700,
    backgroundColor: '#060a12',
    title: 'Substation — Джарвис & Версаль',
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: false,
    },
  });
  mainWindow.once('ready-to-show', () => mainWindow?.show());
  if (DEV_URL) {
    mainWindow.loadURL(DEV_URL);
    mainWindow.webContents.openDevTools({ mode: 'detach' });
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });
  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(() => {
  // Модели распознавания отдаём как models://models/<файл> (вне asar, безRanges не нужно — net.fetch отдаёт поток).
  protocol.handle(SCHEME, async (request) => {
    try {
      const u = new URL(request.url);
      const rel = decodeURIComponent(u.pathname).replace(/^\/+/, '');
      const base = path.resolve(modelsDir());
      const full = path.resolve(base, rel);
      if (!full.startsWith(base + path.sep) && full !== base) {
        return new Response('Forbidden', { status: 403 });
      }
      if (!fs.existsSync(full) || !fs.statSync(full).isFile()) {
        return new Response('Not found', { status: 404 });
      }
      return net.fetch(pathToFileURL(full).toString());
    } catch (e) {
      return new Response(String(e), { status: 500 });
    }
  });

  // Локальное доверенное приложение: разрешаем микрофон и синтез речи.
  session.defaultSession.setPermissionRequestHandler((_wc, permission, callback) => {
    callback(permission === 'media' || permission === 'audioCapture' || permission === 'speaker-selection' || permission === 'notifications' || permission === 'clipboard-sanitized-write');
  });
  session.defaultSession.setPermissionCheckHandler((_wc, permission) => {
    return permission === 'media' || permission === 'audioCapture';
  });

  ipcMain.handle('models:list', async () => {
    try {
      const files = await fsp.readdir(modelsDir());
      return files.filter((f) => /\.(tar\.gz|tgz|zip)$/i.test(f)).sort();
    } catch {
      return [];
    }
  });
  ipcMain.handle('models:dir', () => modelsDir());
  ipcMain.handle('open-external', (_e, url) => {
    if (/^https?:/.test(String(url))) return shell.openExternal(String(url));
    return Promise.resolve();
  });

  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
