// غلاف الديسكتوب: نفس واجهة ER4 في نافذة ويندوز/لينكس، بنفس التخزين المحلي وبنفس ملفات النسخ الاحتياطي.
// مفيش أي حاجة بتتصل بسيرفر غير اللي التطبيق بيعمله أصلًا (التحديث والبوابة).
const { app, BrowserWindow, shell, Menu } = require('electron');
const path = require('node:path');

const isDev = process.env.ER4_DEV === '1';

function createWindow() {
    const win = new BrowserWindow({
        width: 1240,
        height: 860,
        minWidth: 900,
        minHeight: 640,
        backgroundColor: '#0f172a',
        autoHideMenuBar: true,
        title: 'ER4',
        webPreferences: {
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true,
            spellcheck: false,
        },
    });
    if (isDev) void win.loadURL('http://localhost:5173');
    else void win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
    // أي لينك برّه التطبيق (واتساب، بوابة، جوجل) يتفتح في المتصفح مش جوه النافذة.
    win.webContents.setWindowOpenHandler(({ url }) => {
        if (/^https?:/i.test(url)) void shell.openExternal(url);
        return { action: 'deny' };
    });
    win.webContents.on('will-navigate', (e, url) => {
        if (!url.startsWith('file://') && !url.startsWith('http://localhost')) {
            e.preventDefault();
            if (/^https?:/i.test(url)) void shell.openExternal(url);
        }
    });
}

app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    createWindow();
    app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
