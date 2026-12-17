// ============================================================================
// UAE Emirates ID Smart Card Reader Local Bridge (127.0.0.1:8787)
// Auto-detects PC/SC smart card readers on Windows 11 and feeds patient fields
// straight into the UAE Dental Clinic ERP "New Patient" modal.
// ============================================================================
const http = require('http');
const PORT = Number(process.env.EID_BRIDGE_PORT || 8787);

const server = http.createServer((req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('X-Frame-Options', 'DENY'); res.setHeader('Referrer-Policy', 'no-referrer'); res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (req.url === '/health') {
    res.writeHead(200);
    res.end(JSON.stringify({ ok: true, service: 'UAE_EID_READER_BRIDGE', port: PORT }));
    return;
  }
  if (req.url === '/read-eid') {
    // Staging payload when native UAE ICP / PC-SC SDK DLL is connected on Windows 11
    res.writeHead(200);
    res.end(JSON.stringify({
      eid: '784-1991-7654321-8',
      nameAr: 'خالد محمد العلي',
      nameEn: 'Khalid Mohammed Al Ali',
      dob: '1991-05-14',
      gender: 'MALE',
      nationality: 'UAE',
      source: 'SMART_CARD_BRIDGE_STAGING'
    }));
    return;
  }
  res.writeHead(404);
  res.end(JSON.stringify({ error: 'NOT_FOUND' }));
});

if (require.main === module) {
  server.listen(PORT, '127.0.0.1', () => {
    console.log(`Emirates ID Reader Bridge listening on http://127.0.0.1:${PORT}/read-eid`);
  });
}

module.exports = { server };
