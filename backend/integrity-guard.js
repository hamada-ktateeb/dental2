// ============================================================================
// Security Hardening, Authenticated Encryption (AES-256-GCM) & File Integrity
// Zero external dependencies (Node.js built-in crypto / fs / path)
// ============================================================================
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

function applySecurityHeaders(res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(), camera=()');
}

function safeJsonParse(raw, fallback = null) {
  try {
    return { ok: true, data: JSON.parse(String(raw || '{}')) };
  } catch (e) {
    return { ok: false, error: 'INVALID_JSON', data: fallback };
  }
}

function readBodyLimited(req, maxBytes = 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        req.destroy();
        reject(new Error('PAYLOAD_TOO_LARGE'));
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function encryptJsonAesGcm(obj, secret) {
  if (!secret || String(secret).length < 8) throw new Error('ENCRYPTION_SECRET_TOO_SHORT');
  const salt = crypto.randomBytes(16);
  const iv = crypto.randomBytes(12);
  const key = crypto.scryptSync(String(secret), salt, 32);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const plaintext = Buffer.from(JSON.stringify(obj), 'utf8');
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    alg: 'AES-256-GCM',
    kdf: 'scrypt',
    salt: salt.toString('base64'),
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
    ciphertext: encrypted.toString('base64')
  };
}

function decryptJsonAesGcm(envelope, secret) {
  if (!envelope || envelope.alg !== 'AES-256-GCM') throw new Error('UNSUPPORTED_ENVELOPE');
  const salt = Buffer.from(envelope.salt, 'base64');
  const iv = Buffer.from(envelope.iv, 'base64');
  const tag = Buffer.from(envelope.tag, 'base64');
  const ciphertext = Buffer.from(envelope.ciphertext, 'base64');
  const key = crypto.scryptSync(String(secret), salt, 32);
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  const plain = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
  return JSON.parse(plain);
}

function sha256File(filePath) {
  const buf = fs.readFileSync(filePath);
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function walkFiles(rootDir, rel = '') {
  const full = path.join(rootDir, rel);
  let out = [];
  for (const entry of fs.readdirSync(full, { withFileTypes: true })) {
    const nextRel = path.join(rel, entry.name).replace(/\\/g, '/');
    if (nextRel === 'security/integrity-manifest.json') continue;
    if (entry.isDirectory()) out = out.concat(walkFiles(rootDir, nextRel));
    else if (/\.(js|html|json|sql|yml|yaml|ps1|bat|nsh|iss|md)$/i.test(entry.name)) out.push(nextRel);
  }
  return out.sort();
}

function generateIntegrityManifest(rootDir) {
  const files = {};
  for (const rel of walkFiles(rootDir)) {
    files[rel] = sha256File(path.join(rootDir, rel));
  }
  return {
    version: '1.0',
    algorithm: 'SHA-256',
    generatedAt: new Date().toISOString(),
    fileCount: Object.keys(files).length,
    files
  };
}

function verifyIntegrityManifest(rootDir, manifestPath) {
  if (!fs.existsSync(manifestPath)) return { ok: false, reason: 'MANIFEST_MISSING', modified: [], missing: [] };
  const parsed = safeJsonParse(fs.readFileSync(manifestPath, 'utf8'));
  if (!parsed.ok || !parsed.data?.files) return { ok: false, reason: 'MANIFEST_CORRUPT', modified: [], missing: [] };
  const modified = [];
  const missing = [];
  for (const [rel, expectedHash] of Object.entries(parsed.data.files)) {
    const abs = path.join(rootDir, rel);
    if (!fs.existsSync(abs)) { missing.push(rel); continue; }
    if (sha256File(abs) !== expectedHash) modified.push(rel);
  }
  return { ok: modified.length === 0 && missing.length === 0, checked: Object.keys(parsed.data.files).length, modified, missing };
}

module.exports = {
  applySecurityHeaders,
  safeJsonParse,
  readBodyLimited,
  encryptJsonAesGcm,
  decryptJsonAesGcm,
  generateIntegrityManifest,
  verifyIntegrityManifest
};
