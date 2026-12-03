const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  isElectron: true,

  // Data Directory & Setup
  getDataDirectory: () => ipcRenderer.invoke('get-data-directory'),
  selectDataDirectory: () => ipcRenderer.invoke('select-data-directory'),
  getOfflineSetupStatus: () => ipcRenderer.invoke('get-offline-setup-status'),
  completeOfflineSetup: (dirPath) => ipcRenderer.invoke('complete-offline-setup', dirPath),

  // Offline Key-Value Storage
  saveStorageItem: (key, value) => ipcRenderer.invoke('storage-set', key, value),
  getStorageItem: (key) => ipcRenderer.invoke('storage-get', key),
  removeStorageItem: (key) => ipcRenderer.invoke('storage-remove', key),

  // Sync Queue (FIFO + Dead-letter + Corrupt quarantine + Backup)
  enqueueSyncAction: (action) => ipcRenderer.invoke('sync-enqueue', action),
  getSyncQueue: () => ipcRenderer.invoke('sync-get-queue'),
  updateSyncItem: (filename, action) => ipcRenderer.invoke('sync-update-item', filename, action),
  markSyncCompleted: (filename, meta) => ipcRenderer.invoke('sync-mark-completed', filename, meta),
  markSyncFailed: (filename, errorInfo) => ipcRenderer.invoke('sync-mark-failed', filename, errorInfo),
  getSyncCounts: () => ipcRenderer.invoke('sync-get-counts'),
  saveReceiptBackup: (receipt) => ipcRenderer.invoke('save-receipt-backup', receipt),

  // Atomic Daily Bill Numbering (per-restaurant isolated)
  peekBillNumber: (businessDate, restaurantId) => ipcRenderer.invoke('peek-bill-number', businessDate, restaurantId),
  allocateBillNumber: (businessDate, restaurantId) => ipcRenderer.invoke('allocate-bill-number', businessDate, restaurantId),

  // Silent 80mm Thermal Printing
  printSilent: (html, options) => ipcRenderer.invoke('print-silent', html, options),

  // WhatsApp PDF Dispatch
  sendWhatsAppBill: (payload) => ipcRenderer.invoke('send-whatsapp-bill', payload),

  // Native Main-Process HTTP Bridge (avoids app://- CORS origin rejections)
  apiRequest: (req) => ipcRenderer.invoke('api-request', req),

  // Error Logging
  logError: (context, message) => ipcRenderer.invoke('log-error', context, message),
});
