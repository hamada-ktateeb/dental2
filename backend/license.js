/**
 * Cryptographic 1-to-5 Year License Manager
 * Registered & Developed by: Hamada Gomaa
 * Uses HMAC-SHA256 signed tokens with hardware-fingerprint binding & expiry validation.
 */
const crypto = require('crypto');

const MASTER_SIGNING_SECRET = process.env.ERP_LICENSE_SECRET || 'HG-UAE-DENTAL-ERP-2026-CRYPTO-MASTER-KEY';

function generateLicenseKey({ clinicName, years = 1, machineId = 'WIN11-DEFAULT', issuedAt = new Date() }) {
  const durationYears = Number(years);
  if (!Number.isInteger(durationYears) || durationYears < 1 || durationYears > 5) {
    throw new Error('License duration must be between 1 and 5 years.');
  }
  const start = new Date(issuedAt);
  const expiry = new Date(start);
  expiry.setFullYear(expiry.getFullYear() + durationYears);

  const payloadObj = {
    owner: 'Hamada Gomaa',
    clinic: clinicName,
    years: durationYears,
    machineId,
    issued: start.toISOString().slice(0, 10),
    expires: expiry.toISOString().slice(0, 10)
  };
  const payloadB64 = Buffer.from(JSON.stringify(payloadObj)).toString('base64url');
  const sig = crypto.createHmac('sha256', MASTER_SIGNING_SECRET).update(payloadB64).digest('hex').slice(0, 16).toUpperCase();
  return {
    licenseKey: `HG-${durationYears}Y-${sig}-${payloadB64}`,
    payload: payloadObj
  };
}

function verifyLicenseKey(licenseKey, currentMachineId = 'WIN11-DEFAULT', now = new Date()) {
  if (!licenseKey || typeof licenseKey !== 'string' || !licenseKey.startsWith('HG-')) {
    return { valid: false, reason: 'Invalid license key format' };
  }
  const parts = licenseKey.split('-');
  if (parts.length < 4) return { valid: false, reason: 'Malformed license token' };
  const sig = parts[2];
  const payloadB64 = parts.slice(3).join('-');
  const expectedSig = crypto.createHmac('sha256', MASTER_SIGNING_SECRET).update(payloadB64).digest('hex').slice(0, 16).toUpperCase();
  const b1 = Buffer.from(sig), b2 = Buffer.from(expectedSig);
  if (b1.length !== b2.length || !crypto.timingSafeEqual(b1, b2)) {
    return { valid: false, reason: 'Cryptographic signature mismatch (tampered key)' };
  }
  let payload;
  try {
    payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
  } catch (e) {
    return { valid: false, reason: 'Corrupted license payload' };
  }
  if (payload.machineId !== 'ANY' && payload.machineId !== currentMachineId) {
    return { valid: false, reason: 'Hardware binding mismatch' };
  }
  const expTime = new Date(payload.expires + 'T23:59:59Z').getTime();
  if (now.getTime() > expTime) {
    return { valid: false, reason: 'License expired', payload };
  }
  const daysRemaining = Math.ceil((expTime - now.getTime()) / 86400000);
  return { valid: true, daysRemaining, payload };
}

module.exports = { generateLicenseKey, verifyLicenseKey };
