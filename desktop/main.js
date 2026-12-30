'use strict';

const fs = require('fs');
const path = require('path');
const {
  app,
  BrowserWindow,
  Menu,
  ipcMain,
  screen,
  shell,
} = require('electron');

const DEFAULT_APP_URL = 'https://nguyentrungnotsafe.github.io/chesshard.io.vn/';
const APP_USER_MODEL_ID = 'vn.io.chesshard.desktop';

function loadConfig() {
  try {
    const raw = fs.readFileSync(path.join(__dirname, 'config.json'), 'utf8');
    const parsed = JSON.parse(raw);
    if (typeof parsed.appUrl === 'string' && /^https:\/\//i.test(parsed.appUrl.trim())) {
      return {
        appUrl: parsed.appUrl.trim(),
        appName: typeof parsed.appName === 'string' && parsed.appName.trim() ? parsed.appName.trim() : 'ChessHard',
      };
    }
  } catch {
    // Fall back to default URL
  }
  return { appUrl: DEFAULT_APP_URL, appName: 'ChessHard' };
}

const APP_CONFIG = loadConfig();
const APP_ORIGIN = (() => {
  try {
    return new URL(APP_CONFIG.appUrl);
  } catch {
    return new URL(DEFAULT_APP_URL);
  }
})();

const ALLOWED_HOST_SUFFIXES = [
  '.firebaseapp.com',
  '.web.app',
  '.googleapis.com',
  '.gstatic.com',
  '.googleusercontent.com',
  '.google.com',
];

const ALLOWED_EXACT_HOSTS = new Set([
  APP_ORIGIN.hostname.toLowerCase(),
  'chesshard.io.vn',
  'www.chesshard.io.vn',
  'accounts.google.com',
  'apis.google.com',
  'fonts.googleapis.com',
  'fonts.gstatic.com',
]);

function isSafeExternalUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function isAllowedInAppUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === 'file:' && parsed.pathname.toLowerCase().endsWith('/offline.html')) {
      return true;
    }
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return false;
    }
    const host = parsed.hostname.toLowerCase();
    if (ALLOWED_EXACT_HOSTS.has(host)) return true;
    return ALLOWED_HOST_SUFFIXES.some((suffix) => host.endsWith(suffix));
  } catch {
    return false;
  }
}

function isAuthPopupUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return (
      host === 'accounts.google.com' ||
      host === 'apis.google.com' ||
      host.endsWith('.firebaseapp.com') ||
      host.endsWith('.web.app')
    );
  } catch {
    return false;
  }
}

function getWindowStatePath() {
  return path.join(app.getPath('userData'), 'window-state.json');
}

function loadWindowState() {
  const defaults = { width: 1280, height: 800, isMaximized: false };
  try {
    const raw = fs.readFileSync(getWindowStatePath(), 'utf8');
    const saved = JSON.parse(raw);
    const width = Number.isFinite(saved.width) && saved.width >= 960 ? Math.round(saved.width) : defaults.width;
    const height = Number.isFinite(saved.height) && saved.height >= 640 ? Math.round(saved.height) : defaults.height;
    const state = {
      width,
      height,
      isMaximized: Boolean(saved.isMaximized),
    };

    if (Number.isFinite(saved.x) && Number.isFinite(saved.y)) {
      const visible = screen.getAllDisplays().some((display) => {
        const b = display.workArea;
        return (
          saved.x + width > b.x + 80 &&
          saved.x < b.x + b.width - 80 &&
          saved.y + height > b.y + 80 &&
          saved.y < b.y + b.height - 80
        );
      });
      if (visible) {
        state.x = Math.round(saved.x);
        state.y = Math.round(saved.y);
      }
    }
    return state;
  } catch {
    return defaults;
  }
}

function saveWindowState(win) {
  if (!win || win.isDestroyed()) return;
  try {
    const isMaximized = win.isMaximized();
    const bounds = isMaximized ? win.getNormalBounds() : win.getBounds();
    const payload = {
      x: bounds.x,
      y: bounds.y,
      width: bounds.width,
      height: bounds.height,
      isMaximized,
    };
    fs.mkdirSync(path.dirname(getWindowStatePath()), { recursive: true });
    fs.writeFileSync(getWindowStatePath(), JSON.stringify(payload), 'utf8');
  } catch {
    // Ignore non-fatal state write errors
  }
}

function buildDesktopUserAgent(baseUa) {
  const cleaned = String(baseUa || '').replace(/\sElectron\/[^\s]+/i, '');
  return `${cleaned} ChessHardDesktop/${app.getVersion()}`.trim();
}

let mainWindow = null;
let showingOfflinePage = false;

function loadAppHome() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  showingOfflinePage = false;
  mainWindow.loadURL(APP_CONFIG.appUrl);
}

function loadOfflineFallback() {
  if (!mainWindow || mainWindow.isDestroyed() || showingOfflinePage) return;
  showingOfflinePage = true;
  mainWindow.loadFile(path.join(__dirname, 'offline.html'));
}

function createContextMenu(win, params) {
  const template = [];
  if (params.isEditable) {
    template.push(
      { role: 'undo', label: 'Hoàn tác' },
      { role: 'redo', label: 'Làm lại' },
      { type: 'separator' },
      { role: 'cut', label: 'Cắt' },
      { role: 'copy', label: 'Sao chép' },
      { role: 'paste', label: 'Dán' },
      { role: 'selectAll', label: 'Chọn tất cả' }
    );
  } else if (params.selectionText && params.selectionText.trim()) {
    template.push(
      { role: 'copy', label: 'Sao chép' },
      { role: 'selectAll', label: 'Chọn tất cả' }
    );
  } else {
    template.push(
      {
        label: 'Quay lại',
        enabled: win.webContents.canGoBack(),
        click: () => win.webContents.goBack(),
      },
      {
        label: 'Tải lại',
        click: () => (showingOfflinePage ? loadAppHome() : win.webContents.reload()),
      },
      {
        label: win.isFullScreen() ? 'Thoát toàn màn hình' : 'Toàn màn hình (F11)',
        click: () => win.setFullScreen(!win.isFullScreen()),
      }
    );
  }
  Menu.buildFromTemplate(template).popup({ window: win });
}

function createMainWindow() {
  const state = loadWindowState();
  const iconPath = path.join(__dirname, 'resources', 'icon.png');

  mainWindow = new BrowserWindow({
    title: APP_CONFIG.appName,
    width: state.width,
    height: state.height,
    x: state.x,
    y: state.y,
    minWidth: 960,
    minHeight: 640,
    backgroundColor: '#05070D',
    autoHideMenuBar: true,
    show: false,
    icon: iconPath,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
      backgroundThrottling: false,
    },
  });

  mainWindow.setMenuBarVisibility(false);

  const userAgent = buildDesktopUserAgent(mainWindow.webContents.getUserAgent());
  mainWindow.webContents.setUserAgent(userAgent);

  let shown = false;
  const revealWindow = () => {
    if (shown || !mainWindow || mainWindow.isDestroyed()) return;
    shown = true;
    if (state.isMaximized) {
      mainWindow.maximize();
    }
    mainWindow.show();
    mainWindow.focus();
  };

  mainWindow.once('ready-to-show', revealWindow);
  setTimeout(revealWindow, 4000);

  let saveTimer = null;
  const scheduleSave = () => {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(() => saveWindowState(mainWindow), 300);
  };
  mainWindow.on('resize', scheduleSave);
  mainWindow.on('move', scheduleSave);
  mainWindow.on('maximize', scheduleSave);
  mainWindow.on('unmaximize', scheduleSave);
  mainWindow.on('close', () => saveWindowState(mainWindow));
  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  mainWindow.webContents.on('context-menu', (_event, params) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      createContextMenu(mainWindow, params);
    }
  });

  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown' || !mainWindow || mainWindow.isDestroyed()) return;

    if (input.key === 'F11') {
      event.preventDefault();
      mainWindow.setFullScreen(!mainWindow.isFullScreen());
      return;
    }
    if (input.key === 'F5' || (input.control && !input.alt && input.key.toLowerCase() === 'r')) {
      event.preventDefault();
      if (showingOfflinePage) {
        loadAppHome();
      } else if (input.shift) {
        mainWindow.webContents.reloadIgnoringCache();
      } else {
        mainWindow.webContents.reload();
      }
      return;
    }
    if (input.alt && input.key === 'ArrowLeft' && mainWindow.webContents.canGoBack()) {
      event.preventDefault();
      mainWindow.webContents.goBack();
      return;
    }
    if (input.alt && input.key === 'ArrowRight' && mainWindow.webContents.canGoForward()) {
      event.preventDefault();
      mainWindow.webContents.goForward();
      return;
    }
    if (input.control && !input.alt && (input.key === '=' || input.key === '+')) {
      event.preventDefault();
      const next = Math.min(1.5, Number((mainWindow.webContents.getZoomFactor() + 0.1).toFixed(2)));
      mainWindow.webContents.setZoomFactor(next);
      return;
    }
    if (input.control && !input.alt && input.key === '-') {
      event.preventDefault();
      const next = Math.max(0.7, Number((mainWindow.webContents.getZoomFactor() - 0.1).toFixed(2)));
      mainWindow.webContents.setZoomFactor(next);
      return;
    }
    if (input.control && !input.alt && input.key === '0') {
      event.preventDefault();
      mainWindow.webContents.setZoomFactor(1.0);
    }
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isAuthPopupUrl(url)) {
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          width: 500,
          height: 660,
          backgroundColor: '#05070D',
          autoHideMenuBar: true,
          parent: mainWindow,
          icon: iconPath,
          webPreferences: {
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true,
          },
        },
      };
    }
    if (isSafeExternalUrl(url)) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (isAllowedInAppUrl(url)) {
      if (/^https?:/i.test(url)) {
        showingOfflinePage = false;
      }
      return;
    }
    event.preventDefault();
    if (isSafeExternalUrl(url)) {
      shell.openExternal(url);
    }
  });

  mainWindow.webContents.on('did-fail-load', (_event, errorCode, _errorDescription, validatedURL, isMainFrame) => {
    if (!isMainFrame) return;
    // -3 is ERR_ABORTED (normal during fast redirects/navigation)
    if (errorCode === -3) return;
    if (typeof validatedURL === 'string' && validatedURL.startsWith('file://')) return;
    loadOfflineFallback();
  });

  mainWindow.webContents.on('page-title-updated', (event) => {
    event.preventDefault();
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.setTitle(APP_CONFIG.appName);
    }
  });

  loadAppHome();
}

ipcMain.on('chesshard:retry', (event) => {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (event.sender !== mainWindow.webContents) return;
  const currentUrl = event.sender.getURL() || '';
  if (!currentUrl.startsWith('file://')) return;
  loadAppHome();
});

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  });

  app.whenReady().then(() => {
    app.setAppUserModelId(APP_USER_MODEL_ID);
    Menu.setApplicationMenu(null);
    createMainWindow();
  });

  app.on('window-all-closed', () => {
    app.quit();
  });
}
