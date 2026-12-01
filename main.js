const { app, BrowserWindow, ipcMain, desktopCapturer, screen, session, globalShortcut } = require('electron');
const { spawn, execFile } = require('child_process');
const path = require('path'), fs = require('fs');

let ctl, proj, pendingId = null, seq = 0, curSlot = 0, helperExe = null;
const helpers = new Map();
const preload = path.join(__dirname, 'preload.js');

// ---- capture helper: compiled once with the C# compiler that ships with Windows ----
const helperReady = new Promise(res => app.whenReady().then(() => {
  if (process.platform !== 'win32') return res(false);
  const dir = app.getPath('userData'), exe = path.join(dir, 'helper.exe'), src = path.join(dir, 'helper.cs');
  const code = fs.readFileSync(path.join(__dirname, 'helper.cs'), 'utf8');
  let same = false;
  try { same = fs.existsSync(exe) && fs.readFileSync(src, 'utf8') === code; } catch (e) {}
  if (same) { helperExe = exe; return res(true); }
  fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(src, code);
  const csc = path.join(process.env.WINDIR || 'C:\\Windows', 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe');
  execFile(csc, ['/nologo', '/optimize+', '/r:System.Drawing.dll', '/out:' + exe, src], err => {
    if (err) return res(false);
    helperExe = exe; res(true);
  });
}));

function startHelper(slot, o, d) {
  const sf = d.scaleFactor;
  const child = spawn(helperExe, [o.sourceId.split(':')[1], String(o.fps), String(Math.round(d.bounds.width * sf)), String(Math.round(d.bounds.height * sf)), o.fps > 60 ? '70' : '80'],
    { stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true });
  let buf = Buffer.alloc(0);
  child.stdout.on('data', c => {
    buf = Buffer.concat([buf, c]);
    while (buf.length >= 5) {
      const len = buf.readInt32LE(1);
      if (buf.length < 5 + len) break;
      const type = buf[0], payload = new Uint8Array(buf.subarray(5, 5 + len));
      buf = buf.subarray(5 + len);
      if (type === 9) { if (slot === curSlot && proj) proj.close(); continue; } // source app was closed
      if (proj && !proj.isDestroyed()) proj.webContents.send('pkt', slot, type, payload);
    }
  });
  child.on('exit', () => helpers.delete(slot));
  helpers.set(slot, child);
}
const retire = slot => { const c = helpers.get(slot); if (c) { c.kill(); helpers.delete(slot); } };

function createControl() {
  ctl = new BrowserWindow({
    width: 1120, height: 780, minWidth: 920, minHeight: 640, title: 'Stage',
    backgroundColor: '#0a0b0c', titleBarStyle: 'hidden',
    titleBarOverlay: { color: '#0a0b0c', symbolColor: '#7d838b', height: 40 },
    webPreferences: { preload }
  });
  ctl.setMenuBarVisibility(false);
  ctl.loadFile('index.html');
}

const hostId = () => ctl ? screen.getDisplayMatching(ctl.getBounds()).id : screen.getPrimaryDisplay().id;
const listDisplays = () => {
  const host = hostId();
  return screen.getAllDisplays().map((d, i) => ({
    id: d.id, n: i + 1, bounds: d.bounds, host: d.id === host, hz: Math.round(d.displayFrequency) || 60,
    w: Math.round(d.bounds.width * d.scaleFactor), h: Math.round(d.bounds.height * d.scaleFactor)
  }));
};
ipcMain.handle('displays', listDisplays);
ipcMain.handle('engine', async () => ({ helper: await helperReady }));

ipcMain.handle('sources', async () => {
  const s = await desktopCapturer.getSources({ types: ['window'], thumbnailSize: { width: 480, height: 300 }, fetchWindowIcons: true });
  return s
    .filter(x => x.name && !x.thumbnail.isEmpty() && !['Stage', 'Stage Output'].includes(x.name))
    .map(x => ({ id: x.id, name: x.name, thumb: x.thumbnail.toDataURL(), icon: x.appIcon && !x.appIcon.isEmpty() ? x.appIcon.toDataURL() : '' }));
});

function push(o) {
  if (!proj || proj.isDestroyed()) return;
  const d = screen.getAllDisplays().find(x => x.id === o.displayId);
  if (o.engine === 'native' || !helperExe || !d) {
    return proj.webContents.executeJavaScript(`window.go(${JSON.stringify({ ...o, engine: 'native' })})`, true);
  }
  const slot = ++seq; curSlot = slot;
  proj.webContents.send('slot', { slot, o });
  startHelper(slot, o, d);
}

ipcMain.handle('start', async (_, o) => {
  await helperReady;
  const d = screen.getAllDisplays().find(x => x.id === o.displayId);
  if (!d) return { error: 'That screen is not connected any more. Pick another one.' };
  if (d.id === hostId()) return { error: 'That is the screen Stage is on (your PC). Pick the other screen.' };
  pendingId = o.sourceId;
  if (proj) { proj.removeAllListeners('closed'); proj.close(); helpers.forEach(c => c.kill()); helpers.clear(); }
  const b = d.bounds;
  proj = new BrowserWindow({
    x: b.x, y: b.y, width: b.width, height: b.height, show: false, frame: false, resizable: false, movable: false,
    fullscreenable: false, focusable: false, skipTaskbar: true, backgroundColor: '#000', title: 'Stage Output',
    webPreferences: { preload }
  });
  proj.setAlwaysOnTop(true, 'screen-saver');
  proj.setIgnoreMouseEvents(true);
  proj.setBounds(b);
  proj.loadFile('project.html');
  proj.once('ready-to-show', () => { proj.setBounds(b); proj.showInactive(); });
  proj.webContents.once('did-finish-load', () => push(o));
  proj.on('closed', () => { proj = null; helpers.forEach(c => c.kill()); helpers.clear(); ctl && ctl.webContents.send('stopped'); });
  return { ok: true };
});

ipcMain.handle('update', (_, o) => { pendingId = o.sourceId; push(o); });
ipcMain.handle('live', (_, o) => proj && proj.webContents.send('live', o));
ipcMain.handle('retire', (_, slot) => retire(slot));
ipcMain.handle('stop', () => proj && proj.close());

app.whenReady().then(() => {
  session.defaultSession.setDisplayMediaRequestHandler(async (req, cb) => {
    const s = await desktopCapturer.getSources({ types: ['window'] });
    const v = s.find(x => x.id === pendingId);
    v ? cb({ video: v }) : cb({});
  });
  globalShortcut.register('Control+Alt+Right', () => ctl && ctl.webContents.send('cycle', 1));
  globalShortcut.register('Control+Alt+Left', () => ctl && ctl.webContents.send('cycle', -1));
  globalShortcut.register('Control+Alt+S', () => proj && proj.close());
  createControl();
  ['display-added', 'display-removed', 'display-metrics-changed'].forEach(e => screen.on(e, () => ctl && ctl.webContents.send('displays')));
});
app.on('window-all-closed', () => app.quit());
app.on('quit', () => helpers.forEach(c => c.kill()));
