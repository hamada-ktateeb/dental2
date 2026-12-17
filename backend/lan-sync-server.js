// ============================================================================
// UAE Dental Clinic ERP — Zero-Dependency Multi-Device LAN & Mobile Sync Server
// Runs on the main Reception PC and shares ONE live database across:
//   - All clinic Windows 11 PCs (Reception, Doctors, Accountant, Admin)
//   - All Doctor Phones & Tablets (doctor_mobile.html)
// ============================================================================
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = path.join(__dirname, 'data');
const _dbArg = (process.argv.find(a => a.startsWith('--db-path=')) || '').split('=')[1];
const DB_FILE = process.env.DB_PATH || _dbArg || path.join(DATA_DIR, 'clinic_central_db.json');
const DB_PARENT = path.dirname(DB_FILE);
if (!fs.existsSync(DB_PARENT)) fs.mkdirSync(DB_PARENT, { recursive: true });
const FRONTEND_DIR = path.join(__dirname, '..', 'frontend');

if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

let centralState = { version: 1, updatedAt: new Date().toISOString(), payload: null };
if (fs.existsSync(DB_FILE)) {
  try { centralState = JSON.parse(fs.readFileSync(DB_FILE, 'utf8')); } catch (e) {}
}

const sseClients = new Set();
function broadcastUpdate(meta) {
  const msg = `data: ${JSON.stringify(meta)}\n\n`;
  for (const res of sseClients) {
    try { res.write(msg); } catch (e) { sseClients.delete(res); }
  }
}

function getLanIps() {
  const nets = os.networkInterfaces();
  const ips = [];
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) ips.push(net.address);
    }
  }
  return ips.length ? ips : ['127.0.0.1'];
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.svg': 'image/svg+xml'
};

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', chunk => { raw += chunk; if (raw.length > 25 * 1024 * 1024) reject(new Error('PAYLOAD_TOO_LARGE')); });
    req.on('end', () => { try { resolve(raw ? JSON.parse(raw) : {}); } catch (e) { reject(e); } });
  });
}

const server = http.createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('X-Frame-Options', 'DENY'); res.setHeader('Referrer-Policy', 'no-referrer'); res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return; }

  const urlPath = (req.url || '/').split('?')[0];

  // Real-time Server-Sent Events stream for instant multi-PC / mobile refresh
  if (urlPath === '/api/events') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
    res.write(`data: ${JSON.stringify({ type: 'CONNECTED', version: centralState.version })}\n\n`);
    sseClients.add(res);
    req.on('close', () => sseClients.delete(res));
    return;
  }

  // Health & LAN Info
  if (urlPath === '/api/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true, version: centralState.version, updatedAt: centralState.updatedAt, lanIps: getLanIps(), clients: sseClients.size }));
    return;
  }

  // Fetch Central Database State
  if (urlPath === '/api/state' && req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(centralState));
    return;
  }

  // Save / Sync Central Database State
  if (urlPath === '/api/state' && (req.method === 'POST' || req.method === 'PUT')) {
    try {
      const body = await readJsonBody(req);
      if (body.expectedVersion && body.expectedVersion !== centralState.version) {
        res.writeHead(409, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'VERSION_CONFLICT', currentVersion: centralState.version }));
        return;
      }
      centralState = { version: centralState.version + 1, updatedAt: new Date().toISOString(), payload: body.payload || body };
      fs.writeFileSync(DB_FILE, JSON.stringify(centralState, null, 2), 'utf8');
      broadcastUpdate({ type: 'STATE_UPDATED', version: centralState.version, updatedAt: centralState.updatedAt });
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true, version: centralState.version, updatedAt: centralState.updatedAt }));
    } catch (e) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: e.message }));
    }
    return;
  }

  // Serve Desktop Web App & Doctor Mobile Companion App
  const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
  const safePath = path.normalize(path.join(FRONTEND_DIR, rel));
  if (safePath.startsWith(FRONTEND_DIR) && fs.existsSync(safePath) && fs.statSync(safePath).isFile()) {
    const ext = path.extname(safePath).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    fs.createReadStream(safePath).pipe(res);
    return;
  }

  res.writeHead(404, { 'Content-Type': 'text/plain' });
  res.end('Not Found');
});

if (require.main === module) {
  server.listen(PORT, '0.0.0.0', () => {
    const ips = getLanIps();
    console.log('===============================================================');
    console.log('  UAE Dental Clinic ERP — Multi-Device Clinic Sync Server LIVE');
    console.log('===============================================================');
    console.log(`  Desktop PCs URL   : http://${ips[0]}:${PORT}/`);
    console.log(`  Doctor Mobile App : http://${ips[0]}:${PORT}/doctor_mobile.html`);
    console.log(`  Central DB File   : ${DB_FILE}`);
    console.log('===============================================================');
  });
}

module.exports = { server };
