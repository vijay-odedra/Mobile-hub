const { app, BrowserWindow, shell, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');
const http = require('http');

let mainWindow = null;
let splashWindow = null;
const PORT = process.env.PORT || 3002;
const pkg = require('../package.json');

// Set Windows App User Model ID for proper taskbar & Installed Apps grouping
if (process.platform === 'win32') {
  app.setAppUserModelId('com.stockly.retail');
}

// Enforce single instance lock (prevents multiple unwanted instances)
const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });
}

// Safe Windows user-writable directories in %APPDATA%\Stockly\ (never write inside Program Files)
const userDataPath = app.getPath('userData');
const stocklyDataDir = path.join(userDataPath, 'data');
const stocklyLogsDir = path.join(userDataPath, 'logs');
const stocklyConfigDir = path.join(userDataPath, 'config');

for (const dir of [stocklyDataDir, stocklyLogsDir, stocklyConfigDir]) {
  if (!fs.existsSync(dir)) {
    try { fs.mkdirSync(dir, { recursive: true }); } catch {}
  }
}

process.env.STOCKLY_DATA_DIR = stocklyDataDir;
process.env.STOCKLY_LOGS_DIR = stocklyLogsDir;
process.env.STOCKLY_CONFIG_DIR = stocklyConfigDir;

const logFile = path.join(stocklyLogsDir, 'stockly.log');
function log(msg) {
  try {
    fs.appendFileSync(logFile, `[${new Date().toISOString()}] ${msg}\n`);
  } catch {}
}

log(`Starting Stockly Desktop v${pkg.version}...`);

// Resolve install directory (handles both packaged Inno Setup/Electron & dev)
const appDir = path.dirname(process.execPath);
function findBundledDir(names) {
  const roots = [appDir, process.resourcesPath || '', path.join(__dirname, '..')];
  for (const r of roots) {
    if (!r) continue;
    for (const n of names) {
      const candidate = path.join(r, n);
      if (fs.existsSync(candidate)) return candidate;
    }
  }
  return null;
}

// Initialize user config from bundled read-only config without overwriting existing user settings
try {
  const bundledConfig = findBundledDir(['config', 'database-and-config']);
  if (bundledConfig) {
    for (const file of fs.readdirSync(bundledConfig)) {
      const src = path.join(bundledConfig, file);
      const dst = path.join(stocklyConfigDir, file);
      if (fs.lstatSync(src).isFile() && !fs.existsSync(dst)) {
        fs.copyFileSync(src, dst);
      }
    }
    log(`Initialized config directory from ${bundledConfig}`);
  }
} catch (e) {
  log(`Config init note: ${e.message}`);
}

// Never pass private service-account keys inside client desktop app
delete process.env.FIREBASE_SERVICE_ACCOUNT_PATH;

// Start embedded local helper/static Express server
try {
  require('../server.js');
  log('Embedded server started');
} catch (err) {
  log(`Embedded server note: ${err.stack || err.message}`);
}

function waitForServer(url, timeout = 15000) {
  const startTime = Date.now();
  return new Promise((resolve) => {
    const check = () => {
      http.get(url, (res) => {
        if (res.statusCode < 500) {
          return resolve(true);
        }
        setTimeout(check, 200);
      }).on('error', () => {
        if (Date.now() - startTime > timeout) {
          resolve(false);
        } else {
          setTimeout(check, 200);
        }
      });
    };
    check();
  });
}

function createSplashWindow() {
  splashWindow = new BrowserWindow({
    width: 440,
    height: 290,
    frame: false,
    transparent: true,
    resizable: false,
    center: true,
    alwaysOnTop: true,
    icon: path.join(__dirname, '..', 'build', 'icon.ico'),
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true
    }
  });
  splashWindow.loadFile(path.join(__dirname, 'splash.html'));
  splashWindow.on('closed', () => {
    splashWindow = null;
  });
}

async function createWindow() {
  createSplashWindow();

  mainWindow = new BrowserWindow({
    width: 1366,
    height: 850,
    minWidth: 1024,
    minHeight: 700,
    title: `Stockly v${pkg.version} - Retail & Inventory Management Suite`,
    icon: path.join(__dirname, '..', 'build', 'icon.ico'),
    backgroundColor: '#f8fafc',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true
    },
    autoHideMenuBar: true
  });

  const appUrl = `http://127.0.0.1:${PORT}`;
  await waitForServer(`${appUrl}/api/app/info`);

  mainWindow.loadURL(appUrl);

  mainWindow.once('ready-to-show', () => {
    log('Main window ready to show');
    if (splashWindow && !splashWindow.isDestroyed()) {
      splashWindow.close();
    }
    mainWindow.show();
  });

  mainWindow.webContents.on('did-fail-load', (event, errorCode, errorDescription) => {
    log(`Load failed (${errorCode}): ${errorDescription}, retrying...`);
    setTimeout(() => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.loadURL(appUrl);
      }
    }, 1000);
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('blob:') || url.startsWith('data:')) {
      return { action: 'allow' };
    }
    if (url.startsWith('http://') || url.startsWith('https://')) {
      shell.openExternal(url);
      return { action: 'deny' };
    }
    return { action: 'allow' };
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

ipcMain.handle('print-invoice', async () => {
  if (mainWindow) {
    mainWindow.webContents.print({ silent: false, printBackground: true });
    return true;
  }
  return false;
});

ipcMain.handle('open-url', async (event, url) => {
  if (url) {
    shell.openExternal(url);
    return true;
  }
  return false;
});

ipcMain.handle('open-folder', async (event, folderType) => {
  let targetPath = null;
  if (folderType === 'apk') {
    targetPath = findBundledDir([path.join('assets', 'APK'), 'APK']);
  } else if (folderType === 'config') {
    targetPath = stocklyConfigDir;
  } else if (folderType === 'logs') {
    targetPath = stocklyLogsDir;
  } else if (folderType === 'data' || folderType === 'db') {
    targetPath = stocklyDataDir;
  }
  if (targetPath && fs.existsSync(targetPath)) {
    await shell.openPath(targetPath);
    return { success: true, path: targetPath };
  }
  return { success: false };
});

ipcMain.handle('get-app-info', async () => {
  return {
    name: pkg.productName || 'Stockly',
    version: pkg.version,
    projectId: process.env.FIREBASE_PROJECT_ID || 'stockly-dcbdb',
    userDataDir: userDataPath,
    logsDir: stocklyLogsDir,
    configDir: stocklyConfigDir,
    dataDir: stocklyDataDir
  };
});

if (gotTheLock) {
  app.whenReady().then(() => {
    createWindow();
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
