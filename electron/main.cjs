'use strict';

const { app, BrowserWindow, net, protocol, shell } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const APP_SCHEME = 'droppress';
const APP_HOST = 'app';
const APP_ORIGIN = `${APP_SCHEME}://${APP_HOST}/`;
const DIST_ROOT = path.resolve(__dirname, '..', 'dist');
const ICON_PATH = path.resolve(__dirname, 'icon.ico');

// Register custom privileged scheme BEFORE app is ready so localStorage,
// IndexedDB, Web Crypto (ECDSA P-256), and ES module imports behave like HTTPS
// with zero open TCP ports and zero firewall prompts.
protocol.registerSchemesAsPrivileged([
  {
    scheme: APP_SCHEME,
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
    },
  },
]);

function resolveDistFile(requestUrl) {
  let pathname = '/';
  try {
    const parsed = new URL(requestUrl);
    pathname = decodeURIComponent(parsed.pathname || '/');
  } catch {
    pathname = '/';
  }

  // Strip leading slashes and resolve strictly inside dist/
  const relativePath = pathname.replace(/^\/+/, '');
  const candidate = path.resolve(DIST_ROOT, relativePath || 'index.html');
  const relCheck = path.relative(DIST_ROOT, candidate);
  if (relCheck.startsWith('..') || path.isAbsolute(relCheck)) {
    return null;
  }

  if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
    return candidate;
  }

  // SPA fallback for extensionless navigation routes only
  if (!path.extname(relativePath)) {
    const indexHtml = path.join(DIST_ROOT, 'index.html');
    if (fs.existsSync(indexHtml)) {
      return indexHtml;
    }
  }

  return null;
}

function isExternalWebUrl(url) {
  return /^https?:\/\//i.test(url);
}

function createMainWindow() {
  const win = new BrowserWindow({
    title: 'DropPress',
    width: 1280,
    height: 820,
    minWidth: 900,
    minHeight: 640,
    backgroundColor: '#0B0D10',
    autoHideMenuBar: true,
    show: false,
    icon: fs.existsSync(ICON_PATH) ? ICON_PATH : undefined,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
      webSecurity: true,
    },
  });

  // Remove default Electron menu bar for a clean distraction-free studio feel
  win.setMenuBarVisibility(false);

  // Reveal only once painted to prevent white startup flash
  win.once('ready-to-show', () => {
    win.show();
  });

  // Keep external links (Toolbox directory, GitHub feedback, checkout) in the user's browser
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isExternalWebUrl(url)) {
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  win.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith(APP_ORIGIN)) {
      event.preventDefault();
      if (isExternalWebUrl(url)) {
        void shell.openExternal(url);
      }
    }
  });

  // Prevent Chromium from replacing the SPA when a user drops a file near edges
  win.webContents.on('before-input-event', (event, input) => {
    if (input.type === 'keyDown' && input.key === 'F12') {
      win.webContents.toggleDevTools();
      event.preventDefault();
    }
  });

  void win.loadURL(APP_ORIGIN);
  return win;
}

// Single-instance lock so launching DropPress.exe twice focuses the open window
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    const existing = BrowserWindow.getAllWindows()[0];
    if (existing) {
      if (existing.isMinimized()) existing.restore();
      existing.focus();
    }
  });

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
};

  app.whenReady().then(() => {
    protocol.handle(APP_SCHEME, async (request) => {
      const filePath = resolveDistFile(request.url);
      if (!filePath) {
        return new Response('Not Found', { status: 404 });
      }

      const response = await net.fetch(pathToFileURL(filePath).toString());
      const headers = new Headers(response.headers);
      const ext = path.extname(filePath).toLowerCase();
      if (MIME_TYPES[ext]) {
        headers.set('Content-Type', MIME_TYPES[ext]);
      }
      // Enable cross-origin isolation for optional WASM/SharedArrayBuffer features
      headers.set('Cross-Origin-Opener-Policy', 'same-origin');
      headers.set('Cross-Origin-Embedder-Policy', 'credentialless');
      return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers,
      });
    });

    createMainWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createMainWindow();
      }
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}
