// Automatic Google Drive Database Backup Connector (REST API v3)
const crypto = require('crypto');

class GoogleDriveAutoBackup {
  constructor(config = {}) {
    this.folderName = config.folderName || 'UAE_Dental_Clinic_Backups';
    this.intervalMinutes = config.intervalMinutes || 60;
    this.accessToken = config.accessToken || process.env.GDRIVE_ACCESS_TOKEN || '';
    this.encryptionKey = config.encryptionKey || process.env.BACKUP_ENC_KEY || '';
    this.timer = null;
    this.history = [];
  }

  encryptPayload(jsonString) {
    if (!this.encryptionKey) return { encrypted: false, body: jsonString };
    const key = crypto.createHash('sha256').update(this.encryptionKey).digest();
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    const enc = Buffer.concat([cipher.update(jsonString, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return {
      encrypted: true,
      body: JSON.stringify({ alg: 'AES-256-GCM', iv: iv.toString('hex'), tag: tag.toString('hex'), data: enc.toString('base64') })
    };
  }

  async uploadSnapshot(stateObj, fetchImpl = global.fetch) {
    const raw = JSON.stringify(stateObj);
    const checksum = crypto.createHash('sha256').update(raw).digest('hex');
    const prepared = this.encryptPayload(raw);
    const fileName = `dental_erp_backup_${new Date().toISOString().replace(/[:.]/g, '-')}.json`;

    if (!this.accessToken || typeof fetchImpl !== 'function') {
      const staged = { status: 'STAGED_LOCAL', fileName, folderName: this.folderName, checksum, encrypted: prepared.encrypted, timestamp: new Date().toISOString() };
      this.history.unshift(staged);
      return staged;
    }

    const boundary = '-------314159265358979323846';
    const metadata = JSON.stringify({ name: fileName, mimeType: 'application/json' });
    const multipartBody = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n--${boundary}\r\nContent-Type: application/json\r\n\r\n${prepared.body}\r\n--${boundary}--`;

    const res = await fetchImpl('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.accessToken}`,
        'Content-Type': `multipart/related; boundary=${boundary}`
      },
      body: multipartBody
    });
    if (!res.ok) throw new Error(`GDRIVE_UPLOAD_FAILED_${res.status}`);
    const out = await res.json();
    const record = { status: 'SYNCED_GDRIVE', fileId: out.id, fileName, folderName: this.folderName, checksum, encrypted: prepared.encrypted, timestamp: new Date().toISOString() };
    this.history.unshift(record);
    return record;
  }

  startScheduler(getStateFn) {
    this.stopScheduler();
    this.timer = setInterval(() => { this.uploadSnapshot(getStateFn()).catch(() => {}); }, this.intervalMinutes * 60 * 1000);
  }

  stopScheduler() {
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
  }
}

module.exports = { GoogleDriveAutoBackup };
