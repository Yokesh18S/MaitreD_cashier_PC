const { app, BrowserWindow, Menu, ipcMain, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const whatsappSender = require('./whatsappSender');

// Load .env from app path or packaged resources
(function loadEnv() {
  try {
    const dotenv = require('dotenv');
    const candidates = [
      path.join(process.cwd(), '.env'),
      path.join(__dirname, '..', '.env'),
      process.resourcesPath ? path.join(process.resourcesPath, '.env') : null,
    ].filter(Boolean);
    for (const p of candidates) {
      if (fs.existsSync(p)) {
        dotenv.config({ path: p });
        break;
      }
    }
  } catch (err) {
    console.warn('dotenv load warning:', err.message);
  }
})();

let mainWindow = null;
let loadURL = null;

if (!process.env.ELECTRON_START_URL) {
  const serveMod = require('electron-serve');
  const serve = serveMod.default || serveMod;
  loadURL = serve({ directory: path.join(__dirname, '..', 'dist') });
}

// --- Atomic File Utilities & Path Traversal Protection ---

function getConfigFilePath() {
  return path.join(app.getPath('userData'), 'pos-desktop-config.json');
}

function readDesktopConfig() {
  const cfgPath = getConfigFilePath();
  try {
    if (fs.existsSync(cfgPath)) {
      return JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
    }
  } catch (e) {
    // ignore corrupt config, fallback to defaults
  }
  return {};
}

function writeDesktopConfig(cfg) {
  atomicWriteFileSync(getConfigFilePath(), JSON.stringify(cfg, null, 2));
}

function getDefaultDataDir() {
  return path.join(app.getPath('documents'), 'MaitreD_POS_Data');
}

function getDataDir() {
  const cfg = readDesktopConfig();
  const dir = cfg.dataDirectory || getDefaultDataDir();
  ensureDataDirectories(dir);
  return dir;
}

function getSecurePath(baseDir, ...segments) {
  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(resolvedBase, ...segments);
  const relative = path.relative(resolvedBase, resolvedTarget);
  if (relative.startsWith('..') || path.isAbsolute(relative)) {
    throw new Error(`Path traversal blocked: ${resolvedTarget}`);
  }
  return resolvedTarget;
}

function ensureDirSync(dirPath) {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

function atomicWriteFileSync(targetPath, content) {
  const dir = path.dirname(targetPath);
  ensureDirSync(dir);
  const tmpPath = `${targetPath}.tmp.${process.pid}.${Date.now()}`;
  const fd = fs.openSync(tmpPath, 'w');
  try {
    fs.writeSync(fd, content, 0, 'utf8');
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  fs.renameSync(tmpPath, targetPath);
}

function ensureDataDirectories(baseDir) {
  const subdirs = [
    'sync_queue',
    'sync_completed',
    'sync_failed',
    'sync_queue_corrupt',
    'counters',
    'storage',
    'logs',
    path.join('BackupData', 'Cashier', 'Receipts'),
  ];
  for (const sub of subdirs) {
    ensureDirSync(getSecurePath(baseDir, sub));
  }
}

function appendErrorLog(context, message) {
  try {
    const baseDir = getDataDir();
    const logPath = getSecurePath(baseDir, 'logs', 'error.log');
    const line = `[${new Date().toISOString()}] [${context}] ${String(message)}\n`;
    fs.appendFileSync(logPath, line, 'utf8');
  } catch (err) {
    console.error('Failed to write error log:', err);
  }
}

// --- Monotonic Sequence & Daily Bill Counter ---

function nextMonotonicSequenceId() {
  const baseDir = getDataDir();
  const seqPath = getSecurePath(baseDir, 'counters', 'sync_seq.json');
  let seq = 0;
  try {
    if (fs.existsSync(seqPath)) {
      const data = JSON.parse(fs.readFileSync(seqPath, 'utf8'));
      seq = Number(data.seq || 0);
    }
  } catch (_) {
    seq = 0;
  }
  seq += 1;
  atomicWriteFileSync(seqPath, JSON.stringify({ seq, updatedAt: new Date().toISOString() }));
  return `${String(seq).padStart(12, '0')}-${Date.now()}`;
}

function counterFileForRestaurant(restaurantId) {
  const safeRid = String(restaurantId || 'default').replace(/[^a-zA-Z0-9_-]/g, '');
  return `bill_counter_${safeRid || 'default'}.json`;
}

function readBillCounter(restaurantId = 'default') {
  const baseDir = getDataDir();
  const counterPath = getSecurePath(baseDir, 'counters', counterFileForRestaurant(restaurantId));
  try {
    if (fs.existsSync(counterPath)) {
      return JSON.parse(fs.readFileSync(counterPath, 'utf8'));
    }
  } catch (err) {
    appendErrorLog('billCounter', `Corrupt counter file: ${err.message}`);
  }
  return { businessDate: null, lastNumber: 0 };
}

function peekBillNumber(businessDate, restaurantId = 'default') {
  const state = readBillCounter(restaurantId);
  if (state.businessDate !== businessDate) {
    return 1;
  }
  return Number(state.lastNumber || 0) + 1;
}

function allocateBillNumber(businessDate, restaurantId = 'default') {
  const baseDir = getDataDir();
  const counterPath = getSecurePath(baseDir, 'counters', counterFileForRestaurant(restaurantId));
  const state = readBillCounter(restaurantId);
  let nextNum = 1;
  if (state.businessDate === businessDate) {
    nextNum = Number(state.lastNumber || 0) + 1;
  }
  atomicWriteFileSync(
    counterPath,
    JSON.stringify({
      businessDate,
      restaurantId: String(restaurantId || 'default'),
      lastNumber: nextNum,
      updatedAt: new Date().toISOString(),
    }, null, 2)
  );
  return nextNum;
}

// --- Window Creation ---

async function createMainWindow() {
  Menu.setApplicationMenu(null);

  mainWindow = new BrowserWindow({
    width: 1366,
    height: 860,
    show: false,
    autoHideMenuBar: true,
    title: process.env.EXPO_PUBLIC_HOTEL_NAME ? `${process.env.EXPO_PUBLIC_HOTEL_NAME} POS` : 'MaitreD POS',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow.maximize();
    mainWindow.show();
  });

  const devUrl = process.env.ELECTRON_START_URL;
  if (devUrl) {
    await mainWindow.loadURL(devUrl);
  } else {
    await loadURL(mainWindow);
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// --- IPC Registration ---

function registerIpcHandlers() {
  ipcMain.handle('get-data-directory', () => getDataDir());

  ipcMain.handle('get-offline-setup-status', () => {
    const cfg = readDesktopConfig();
    return {
      configured: Boolean(cfg.offlineSetupCompleted),
      dataDirectory: cfg.dataDirectory || getDefaultDataDir(),
    };
  });

  ipcMain.handle('select-data-directory', async () => {
    const res = await dialog.showOpenDialog(mainWindow, {
      title: 'Select Offline POS Backup & Queue Folder',
      defaultPath: getDataDir(),
      properties: ['openDirectory', 'createDirectory'],
    });
    if (res.canceled || !res.filePaths || res.filePaths.length === 0) {
      return { canceled: true, dataDirectory: getDataDir() };
    }
    const chosen = res.filePaths[0];
    ensureDataDirectories(chosen);
    const cfg = readDesktopConfig();
    cfg.dataDirectory = chosen;
    cfg.offlineSetupCompleted = true;
    writeDesktopConfig(cfg);
    return { canceled: false, dataDirectory: chosen };
  });

  ipcMain.handle('complete-offline-setup', (_, dirPath) => {
    const target = dirPath || getDataDir();
    ensureDataDirectories(target);
    const cfg = readDesktopConfig();
    cfg.dataDirectory = target;
    cfg.offlineSetupCompleted = true;
    writeDesktopConfig(cfg);
    return { success: true, dataDirectory: target };
  });

  // Storage KV
  ipcMain.handle('storage-set', (_, key, value) => {
    const baseDir = getDataDir();
    const safeKey = String(key).replace(/[^a-zA-Z0-9._-]/g, '_');
    const filePath = getSecurePath(baseDir, 'storage', `${safeKey}.json`);
    atomicWriteFileSync(filePath, JSON.stringify({ key, value }));
    return true;
  });

  ipcMain.handle('storage-get', (_, key) => {
    const baseDir = getDataDir();
    const safeKey = String(key).replace(/[^a-zA-Z0-9._-]/g, '_');
    const filePath = getSecurePath(baseDir, 'storage', `${safeKey}.json`);
    if (!fs.existsSync(filePath)) return null;
    try {
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      return parsed.value ?? null;
    } catch (err) {
      appendErrorLog('storage-get', `Failed reading ${safeKey}: ${err.message}`);
      return null;
    }
  });

  ipcMain.handle('storage-remove', (_, key) => {
    const baseDir = getDataDir();
    const safeKey = String(key).replace(/[^a-zA-Z0-9._-]/g, '_');
    const filePath = getSecurePath(baseDir, 'storage', `${safeKey}.json`);
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
    return true;
  });

  // Sync Queue
  ipcMain.handle('sync-enqueue', (_, action) => {
    const baseDir = getDataDir();
    const seqId = nextMonotonicSequenceId();
    const filename = `${seqId}.json`;
    const record = {
      ...action,
      clientActionId: action.clientActionId || action.client_order_id || seqId,
      seqId,
      filename,
      createdAt: action.createdAt || new Date().toISOString(),
      attempts: action.attempts || 0,
      nextRetryAt: action.nextRetryAt || 0,
    };
    const filePath = getSecurePath(baseDir, 'sync_queue', filename);
    atomicWriteFileSync(filePath, JSON.stringify(record, null, 2));
    return record;
  });

  ipcMain.handle('sync-get-queue', () => {
    const baseDir = getDataDir();
    const queueDir = getSecurePath(baseDir, 'sync_queue');
    const corruptDir = getSecurePath(baseDir, 'sync_queue_corrupt');
    ensureDirSync(queueDir);
    ensureDirSync(corruptDir);

    const files = fs.readdirSync(queueDir).filter((f) => f.endsWith('.json')).sort();
    const items = [];
    for (const file of files) {
      const fullPath = getSecurePath(queueDir, file);
      try {
        const parsed = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
        items.push({ ...parsed, filename: file });
      } catch (err) {
        appendErrorLog('sync-get-queue', `Quarantining corrupt file ${file}: ${err.message}`);
        try {
          fs.renameSync(fullPath, getSecurePath(corruptDir, `${Date.now()}_${file}`));
        } catch (_) {}
      }
    }
    return items;
  });

  ipcMain.handle('sync-update-item', (_, filename, updatedAction) => {
    const baseDir = getDataDir();
    const filePath = getSecurePath(baseDir, 'sync_queue', path.basename(filename));
    if (!fs.existsSync(filePath)) return false;
    atomicWriteFileSync(filePath, JSON.stringify(updatedAction, null, 2));
    return true;
  });

  ipcMain.handle('sync-mark-completed', (_, filename, meta) => {
    const baseDir = getDataDir();
    const baseName = path.basename(filename);
    const src = getSecurePath(baseDir, 'sync_queue', baseName);
    const dst = getSecurePath(baseDir, 'sync_completed', baseName);
    if (fs.existsSync(src)) {
      try {
        const existing = JSON.parse(fs.readFileSync(src, 'utf8'));
        atomicWriteFileSync(dst, JSON.stringify({ ...existing, syncedAt: new Date().toISOString(), meta }, null, 2));
        fs.unlinkSync(src);
      } catch (err) {
        fs.renameSync(src, dst);
      }
    }
    return true;
  });

  ipcMain.handle('sync-mark-failed', (_, filename, errorInfo) => {
    const baseDir = getDataDir();
    const baseName = path.basename(filename);
    const src = getSecurePath(baseDir, 'sync_queue', baseName);
    const dst = getSecurePath(baseDir, 'sync_failed', baseName);
    if (fs.existsSync(src)) {
      try {
        const existing = JSON.parse(fs.readFileSync(src, 'utf8'));
        atomicWriteFileSync(dst, JSON.stringify({ ...existing, failedAt: new Date().toISOString(), errorInfo }, null, 2));
        fs.unlinkSync(src);
      } catch (err) {
        fs.renameSync(src, dst);
      }
    }
    appendErrorLog('sync-dead-letter', `${baseName}: ${JSON.stringify(errorInfo)}`);
    return true;
  });

  ipcMain.handle('sync-get-counts', () => {
    const baseDir = getDataDir();
    const countJson = (sub) => {
      const dir = getSecurePath(baseDir, sub);
      if (!fs.existsSync(dir)) return 0;
      return fs.readdirSync(dir).filter((f) => f.endsWith('.json')).length;
    };
    return {
      pending: countJson('sync_queue'),
      failed: countJson('sync_failed'),
      completed: countJson('sync_completed'),
      corrupt: countJson('sync_queue_corrupt'),
    };
  });

  ipcMain.handle('save-receipt-backup', (_, receipt) => {
    const baseDir = getDataDir();
    const safeRid = String(receipt.restaurant_id || receipt.restaurantId || 'default').replace(/[^a-zA-Z0-9_-]/g, '');
    const dateFolder = String(receipt.businessDate || new Date().toISOString().slice(0, 10)).replace(/[^0-9-]/g, '');
    const safeBill = String(receipt.bill_number || receipt.billNo || '0').replace(/[^a-zA-Z0-9_-]/g, '');
    const safeId = String(receipt.client_order_id || Date.now()).replace(/[^a-zA-Z0-9_-]/g, '');
    const target = getSecurePath(baseDir, 'BackupData', 'Cashier', 'Receipts', `rest_${safeRid || 'default'}`, dateFolder, `bill_${safeBill}_${safeId}.json`);
    atomicWriteFileSync(target, JSON.stringify(receipt, null, 2));
    return target;
  });

  // Bill Counter (per-restaurant isolated)
  ipcMain.handle('peek-bill-number', (_, businessDate, restaurantId) => peekBillNumber(businessDate, restaurantId));
  ipcMain.handle('allocate-bill-number', (_, businessDate, restaurantId) => allocateBillNumber(businessDate, restaurantId));

  // Silent Thermal Print (80mm roll)
  ipcMain.handle('print-silent', async (_, html, options = {}) => {
    let tmpHtmlPath = null;
    let printWin = null;
    try {
      printWin = new BrowserWindow({
        show: false,
        width: 320,
        height: 800,
        webPreferences: {
          nodeIntegration: false,
          contextIsolation: true,
        },
      });

      tmpHtmlPath = path.join(os.tmpdir(), `maitred_print_${Date.now()}_${Math.random().toString(36).slice(2, 8)}.html`);
      fs.writeFileSync(tmpHtmlPath, String(html || ''), 'utf8');

      await printWin.loadFile(tmpHtmlPath);

      const printResult = await new Promise((resolve) => {
        printWin.webContents.print(
          {
            silent: true,
            printBackground: true,
            deviceName: options.deviceName || '',
            margins: { marginType: 'none' },
            pageSize: options.pageSize || { width: 72000, height: 297000 },
          },
          (success, failureReason) => {
            resolve({ success, failureReason });
          }
        );
      });

      return printResult;
    } catch (err) {
      appendErrorLog('print-silent', err.message);
      return { success: false, failureReason: err.message };
    } finally {
      if (printWin && !printWin.isDestroyed()) {
        printWin.close();
      }
      if (tmpHtmlPath && fs.existsSync(tmpHtmlPath)) {
        try {
          fs.unlinkSync(tmpHtmlPath);
        } catch (_) {}
      }
    }
  });

  // WhatsApp Bill Dispatch
  ipcMain.handle('send-whatsapp-bill', async (_, payload) => {
    try {
      return await whatsappSender.sendBillBundle(payload);
    } catch (err) {
      appendErrorLog('send-whatsapp-bill', err.message);
      return { success: false, fallbackRequired: true, error: err.message };
    }
  });

  // Native HTTP Bridge for API calls (maintains cookies for /auth/refresh)
  const cookieStore = new Map();
  ipcMain.handle('api-request', async (_, req) => {
    const { url, method = 'GET', headers = {}, body = null, multipartParts = null, timeout = 20000 } = req || {};
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), Number(timeout) || 20000);
    try {
      const targetUrl = new URL(url);
      const reqHeaders = { ...headers };
      const savedCookies = cookieStore.get(targetUrl.origin);
      if (savedCookies && savedCookies.size > 0 && !reqHeaders.Cookie && !reqHeaders.cookie) {
        reqHeaders.Cookie = Array.from(savedCookies.entries())
          .map(([k, v]) => `${k}=${v}`)
          .join('; ');
      }

      let fetchBody = undefined;
      if (Array.isArray(multipartParts)) {
        delete reqHeaders['Content-Type'];
        delete reqHeaders['content-type'];
        const form = new FormData();
        for (const part of multipartParts) {
          if (part.isFile) {
            const buf = Buffer.from(part.base64, 'base64');
            form.append(part.name, new Blob([buf], { type: part.type || 'application/octet-stream' }), part.filename || 'file');
          } else {
            form.append(part.name, String(part.value ?? ''));
          }
        }
        fetchBody = form;
      } else if (body !== null && body !== undefined && !['GET', 'HEAD'].includes(String(method).toUpperCase())) {
        fetchBody = typeof body === 'string' ? body : JSON.stringify(body);
      }

      const response = await fetch(url, {
        method,
        headers: reqHeaders,
        body: fetchBody,
        signal: controller.signal,
      });

      const setCookies = typeof response.headers.getSetCookie === 'function'
        ? response.headers.getSetCookie()
        : response.headers.get('set-cookie')
        ? [response.headers.get('set-cookie')]
        : [];
      if (setCookies.length > 0) {
        if (!cookieStore.has(targetUrl.origin)) cookieStore.set(targetUrl.origin, new Map());
        const originMap = cookieStore.get(targetUrl.origin);
        for (const rawCookie of setCookies) {
          const pair = String(rawCookie).split(';')[0];
          const eqIdx = pair.indexOf('=');
          if (eqIdx > 0) {
            originMap.set(pair.slice(0, eqIdx).trim(), pair.slice(eqIdx + 1).trim());
          }
        }
      }

      const contentType = response.headers.get('content-type') || '';
      const rawText = await response.text();
      let parsedData = rawText;
      if (contentType.includes('application/json') && rawText) {
        try {
          parsedData = JSON.parse(rawText);
        } catch (_) {}
      }

      const respHeaders = {};
      response.headers.forEach((v, k) => {
        respHeaders[k] = v;
      });

      return {
        ok: true,
        status: response.status,
        statusText: response.statusText,
        headers: respHeaders,
        data: parsedData,
      };
    } catch (err) {
      return {
        ok: false,
        code: err.name === 'AbortError' ? 'ECONNABORTED' : 'ERR_NETWORK',
        message: err.message || 'Network Error',
      };
    } finally {
      clearTimeout(timer);
    }
  });

  // Error Log
  ipcMain.handle('log-error', (_, context, message) => {
    appendErrorLog(context, message);
    return true;
  });
}

app.whenReady().then(async () => {
  registerIpcHandlers();
  await createMainWindow();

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
