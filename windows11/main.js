const { app, BrowserWindow, Menu, dialog, ipcMain } = require('electron');
const path = require('path');
const http = require('http');

let isQuitting = false;

// IPC Bridge: Local Emirates ID Smart Card Reader Bridge (127.0.0.1:8787)
ipcMain.handle('eid:read-card', async () => {
  return new Promise((resolve) => {
    const req = http.get('http://127.0.0.1:8787/read-eid', { timeout: 3000 }, (res) => {
      let raw = '';
      res.on('data', (chunk) => { raw += chunk; });
      res.on('end', () => {
        try {
          resolve(JSON.parse(raw));
        } catch (e) {
          resolve({ error: 'INVALID_BRIDGE_RESPONSE' });
        }
      });
    });
    req.on('error', () => resolve({ error: 'BRIDGE_NOT_RUNNING' }));
    req.on('timeout', () => { req.destroy(); resolve({ error: 'BRIDGE_TIMEOUT' }); });
  });
});

// IPC Bridge: Native Windows 11 Save Database Path Picker
ipcMain.handle('db:choose-path', async (event) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  const result = await dialog.showSaveDialog(win, {
    title: 'اختيار مكان حفظ قاعدة البيانات / Choose Database Save Location',
    defaultPath: path.join(app.getPath('documents'), 'UAE_Dental_ERP_Backup.json'),
    filters: [{ name: 'JSON Database', extensions: ['json'] }]
  });
  if (result.canceled || !result.filePath) return { canceled: true };
  return { canceled: false, filePath: result.filePath };
});

function createMainWindow() {
  Menu.setApplicationMenu(null);
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 700,
    title: 'UAE Dental Clinic Management & ERP System',
    icon: path.join(__dirname, 'assets', 'icon.ico'),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      devTools: false,
      webSecurity: true
    }
  });

  // Native Close Confirmation & Auto-Save Trigger
  win.on('close', (e) => {
    if (isQuitting) return;
    e.preventDefault();
    const choice = dialog.showMessageBoxSync(win, {
      type: 'question',
      buttons: ['حفظ وإغلاق / Save & Exit', 'إلغاء / Cancel'],
      defaultId: 0,
      cancelId: 1,
      title: 'تأكيد إغلاق البرنامج / Confirm Exit',
      message: 'هل تريد حفظ جميع البيانات وإغلاق برنامج عيادة الأسنان؟',
      detail: 'سيتم حفظ كافة التعديلات تلقائياً قبل الإغلاق لمنع فقدان أي بيانات.'
    });
    if (choice === 0) {
      win.webContents.executeJavaScript('try { if (typeof saveState === "function") saveState(); } catch(e) {}').finally(() => {
        isQuitting = true;
        app.quit();
      });
    }
  });

  win.webContents.on('context-menu', (e) => e.preventDefault());
  win.webContents.on('before-input-event', (event, input) => {
    const key = String(input.key || '').toLowerCase();
    if (key === 'f12' || (input.control && input.shift && ['i', 'j', 'c'].includes(key)) || (input.control && key === 'u')) {
      event.preventDefault();
    }
  });

  win.loadFile(path.join(__dirname, 'frontend', 'index.html'));
}

app.whenReady().then(() => {
  createMainWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createMainWindow(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
