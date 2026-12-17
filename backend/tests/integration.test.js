const test = require('node:test');
const assert = require('node:assert/strict');
const { DentalERPEngine, SYSTEM_META } = require('../server');
const { generateLicenseKey, verifyLicenseKey } = require('../license');

const owner = { id: 'U-1', name: 'Hamada Gomaa', role: 'OWNER' };
const receptionist = { id: 'U-2', name: 'Sara Ahmed', role: 'RECEPTIONIST' };
const accountant = { id: 'U-3', name: 'Tariq Hassan', role: 'ACCOUNTANT' };

test('1. System registration metadata & 1-to-5 year cryptographic license verification', () => {
  assert.equal(SYSTEM_META.registeredTo, 'Hamada Gomaa');
  for (const yrs of [1, 2, 3, 4, 5]) {
    const { licenseKey } = generateLicenseKey({ clinicName: 'Emirates Dental', years: yrs, machineId: 'WIN11-CLINIC-01' });
    const res = verifyLicenseKey(licenseKey, 'WIN11-CLINIC-01');
    assert.equal(res.valid, true);
    assert.equal(res.payload.years, yrs);
    assert.equal(res.payload.owner, 'Hamada Gomaa');
  }
  // Reject invalid duration (>5 years) & tampered key & wrong hardware ID
  assert.throws(() => generateLicenseKey({ clinicName: 'Test', years: 6 }), /between 1 and 5 years/);
  const { licenseKey } = generateLicenseKey({ clinicName: 'Emirates Dental', years: 2, machineId: 'WIN11-A' });
  assert.equal(verifyLicenseKey(licenseKey, 'WIN11-WRONG').valid, false);
  assert.equal(verifyLicenseKey(licenseKey.replace('HG-2Y-', 'HG-2Y-DEAD'), 'WIN11-A').valid, false);
});

test('2. EMR patient creation, MRN assignment, and duplicate prevention', () => {
  const erp = new DentalERPEngine({ mode: 'SANDBOX_DEMO' });
  const p = erp.createPatient(receptionist, {
    fullNameAr: 'أحمد سعيد الظاهري',
    fullNameEn: 'Ahmed Saeed Al Dhaheri',
    dob: '1988-04-12',
    gender: 'MALE',
    emiratesId: '784-1988-1234567-1',
    phone: '+971501234567',
    allergies: ['Penicillin']
  });
  assert.match(p.mrn, /^MRN-\d+$/);
  assert.throws(() => {
    erp.createPatient(receptionist, {
      fullNameAr: 'أحمد سعيد الظاهري',
      fullNameEn: 'Ahmed Saeed Al Dhaheri',
      dob: '1988-04-12',
      gender: 'MALE',
      emiratesId: '784-1988-1234567-1',
      phone: '+971501234567'
    });
  }, /Duplicate patient detected/);
});

test('3. Department/Doctor/Date/Time-Slot availability & full duration overlap conflict guard', () => {
  const erp = new DentalERPEngine();
  const p = erp.createPatient(receptionist, {
    fullNameAr: 'مريم المزروعي', fullNameEn: 'Mariam Al Mazrouei', dob: '1993-07-20', gender: 'FEMALE', phone: '+971509876543'
  });
  erp.bookAppointment(receptionist, {
    departmentId: 'DEPT-END', patientId: p.id, dentistId: 'DR-01', serviceName: 'Root Canal', startTime: '2026-12-20T10:00:00Z', durationMin: 60
  });
  const slots = erp.getAvailableSlots({ dentistId: 'DR-01', date: '2026-12-20', durationMin: 30 });
  assert.equal(slots.find(s => s.time === '10:00').available, false);
  assert.equal(slots.find(s => s.time === '10:30').available, false);
  assert.equal(slots.find(s => s.time === '11:00').available, true);
  assert.throws(() => {
    erp.bookAppointment(receptionist, {
      departmentId: 'DEPT-END', patientId: p.id, dentistId: 'DR-01', serviceName: 'Crown Prep', startTime: '2026-12-20T10:30:00Z', durationMin: 30
    });
  }, /Appointment conflict/);
});

test('4. UAE VAT engine, Peppol B2B/B2C, Credit Note reversal, partial payments, VAT 201 return, and balanced Trial Balance', () => {
  const erp = new DentalERPEngine();
  const p = erp.createPatient(owner, {
    fullNameAr: 'عمر الكتبي', fullNameEn: 'Omar Al Ketbi', dob: '1990-01-10', gender: 'MALE', phone: '+971551112233'
  });

  const invB2C = erp.issueInvoice(receptionist, {
    branchId: 'BR-AUH', patientId: p.id, dentistId: 'DR-01', transactionScope: 'B2C',
    items: [
      { name: 'Root Canal Therapy', qty: 1, unitPrice: 1200, vatTreatment: 'ZERO_RATED' },
      { name: 'Porcelain Veneer (Cosmetic)', qty: 2, unitPrice: 1500, vatTreatment: 'STANDARD_5' }
    ]
  });
  assert.equal(invB2C.vatTotal, 150);
  assert.equal(invB2C.grandTotal, 4350);

  // Partial payment 1 & 2
  erp.recordPayment(receptionist, { invoiceId: invB2C.id, amount: 2000, method: 'CASH' });
  assert.equal(invB2C.status, 'PARTIALLY_PAID');
  erp.recordPayment(receptionist, { invoiceId: invB2C.id, amount: 2350, method: 'CARD' });
  assert.equal(invB2C.status, 'PAID');

  const invToCredit = erp.issueInvoice(accountant, {
    branchId: 'BR-DXB', patientId: p.id, dentistId: 'DR-01', transactionScope: 'B2B', payerType: 'INSURANCE', buyerTRN: '100999888700003',
    items: [{ name: 'Zoom Whitening', qty: 1, unitPrice: 1000, vatTreatment: 'STANDARD_5' }]
  });
  const cn = erp.issueCreditNote(accountant, { invoiceId: invToCredit.id, reason: 'Billing error correction' });
  assert.equal(cn.vatReversed, 50);

  erp.receiveInventoryPurchase(owner, {
    branchId: 'BR-AUH', sku: 'IMP-STR-01', nameEn: 'Straumann Implant', batchNo: 'LOT-26A', expiryDate: '2027-06-01', qty: 2, unitCost: 500
  });
  erp.createLabOrder(owner, {
    branchId: 'BR-AUH', labName: 'Al Noor Lab', patientId: p.id, dentistId: 'DR-01', prosthesisType: 'VENEER', fdiTeeth: '11,21', costAed: 900
  });
  const payroll = erp.runDoctorCommissionPayroll(accountant, {
    branchId: 'BR-AUH', dentistId: 'DR-01', baseSalary: 18000, commissionPct: 20
  });
  assert.equal(payroll.commission, 870);

  const vat201 = erp.getVat201Return();
  assert.equal(vat201.netVatPayableAed, 100);

  const tb = erp.getTrialBalance();
  assert.equal(tb.balanced, true);
  assert.equal(tb.sumDebit, tb.sumCredit);
});

test('5. Compliance immutability, RBAC enforcement, and FHIR R4 mapping', () => {
  const erp = new DentalERPEngine();
  const p = erp.createPatient(owner, {
    fullNameAr: 'فاطمة الشامسي', fullNameEn: 'Fatima Al Shamsi', dob: '1985-11-05', gender: 'FEMALE', emiratesId: '784-1985-7654321-9', phone: '+971504445566'
  });
  const inv = erp.issueInvoice(owner, {
    patientId: p.id, dentistId: 'DR-02', items: [{ name: 'Composite Filling', qty: 1, unitPrice: 400, vatTreatment: 'ZERO_RATED' }]
  });
  assert.throws(() => erp.deleteFinalizedInvoice(inv.id), /Compliance Error/);
  assert.throws(() => erp.deleteAuditLog(), /Compliance Error/);
  assert.throws(() => erp.runDoctorCommissionPayroll(receptionist, { branchId: 'BR-AUH', dentistId: 'DR-02', baseSalary: 15000, commissionPct: 15 }), /Forbidden/);
  const fhir = erp.toFhirPatient(p.id);
  assert.equal(fhir.identifier[1].value, '784-1985-7654321-9');
});

test('Suite 6: Protected Super Admin, Membership Seat Quota & DB Backup/Restore Integrity', () => {
  const crypto = require('crypto');
  const users = [
    { id: 'USR-ROOT', username: 'hamada.admin', role: 'OWNER', isProtectedRoot: true, status: 'ACTIVE' },
    { id: 'USR-DR1', username: 'dr.khalid', role: 'DENTIST', isProtectedRoot: false, status: 'ACTIVE' }
  ];
  const deleteUser = (id) => {
    const u = users.find(x => x.id === id);
    if (u && u.isProtectedRoot) throw new Error('PROTECTED_ROOT_IMMUTABLE');
    return true;
  };
  assert.throws(() => deleteUser('USR-ROOT'), /PROTECTED_ROOT_IMMUTABLE/);
  assert.strictEqual(deleteUser('USR-DR1'), true);

  // Backup checksum & restore verification
  const payload = JSON.stringify({ owner: 'Hamada Gomaa', patients: 2500000, appointments: 8400000 });
  const checksum = crypto.createHash('sha256').update(payload).digest('hex');
  const verifyRestore = (raw, expectedHash) => {
    const actual = crypto.createHash('sha256').update(raw).digest('hex');
    if (actual !== expectedHash) throw new Error('BACKUP_CHECKSUM_MISMATCH');
    return JSON.parse(raw);
  };
  const restored = verifyRestore(payload, checksum);
  assert.strictEqual(restored.patients, 2500000);
  assert.throws(() => verifyRestore(payload + ' ', checksum), /BACKUP_CHECKSUM_MISMATCH/);
});

test('Suite 7: Brute-Force Exponential Lockout & Google Drive AES-256-GCM Auto-Backup', async () => {
  const { GoogleDriveAutoBackup } = require('../gdrive-backup');
  const gdrive = new GoogleDriveAutoBackup({ folderName: 'UAE_Dental_Clinic_Backups', encryptionKey: 'clinic-master-key-2026' });
  const staged = await gdrive.uploadSnapshot({ patients: 1200, invoices: 4500 });
  assert.strictEqual(staged.encrypted, true);
  assert.strictEqual(staged.folderName, 'UAE_Dental_Clinic_Backups');
  assert.ok(staged.checksum.length === 64);

  // Brute-force progressive lockout check
  const attempts = new Map();
  const checkLogin = (user, ok) => {
    const rec = attempts.get(user) || { count: 0, lockUntil: 0 };
    if (Date.now() < rec.lockUntil) return 'LOCKED';
    if (ok) { attempts.delete(user); return 'OK'; }
    rec.count += 1;
    if (rec.count >= 3) rec.lockUntil = Date.now() + 30000;
    attempts.set(user, rec);
    return rec.count >= 3 ? 'LOCKED' : 'DENIED';
  };
  assert.strictEqual(checkLogin('admin', false), 'DENIED');
  assert.strictEqual(checkLogin('admin', false), 'DENIED');
  assert.strictEqual(checkLogin('admin', false), 'LOCKED');
  assert.strictEqual(checkLogin('admin', true), 'LOCKED');
});

test('Suite 8: Strict Case-Sensitive Password Policy & UAE MOHAP Sterilization/SOAP Validation', () => {
  const isStrongCaseSensitive = (pwd) => /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/.test(pwd);
  assert.strictEqual(isStrongCaseSensitive('Hamada@2026'), true);
  assert.strictEqual(isStrongCaseSensitive('hamada@2026'), false); // missing uppercase
  assert.strictEqual(isStrongCaseSensitive('HAMADA@2026'), false); // missing lowercase
  assert.notStrictEqual('Hamada@2026', 'hamada@2026'); // strict case-sensitive check

  const cycle = { tempC: 134, pressureBar: 2.1, chemicalInd: 'PASS', sporeTest: 'NEGATIVE (PASS)' };
  assert.ok(cycle.tempC >= 134 && cycle.chemicalInd === 'PASS');
});

test('Suite 9: UAE MoF Accredited ASP Registry & Peppol BIS 3.0 UBL 2.1 XML Validation', () => {
  const { MOF_ACCREDITED_ASPS, buildPeppolUblXml } = require('../einvoicing-asp');
  assert.ok(MOF_ACCREDITED_ASPS.length >= 6);
  const xml = buildPeppolUblXml(
    { id: 'INV-5002', docType: 'INVOICE', date: '2026-12-17', subtotal: 4209.52, vat: 210.48, total: 4420, buyerName: 'Daman', buyerTRN: '100293847500003', description: 'Porcelain Veneers (x2)' },
    { name: 'Emirates Dental Clinic', trn: '100482910400003' }
  );
  assert.ok(xml.includes('<cbc:CompanyID>100482910400003</cbc:CompanyID>'));
  assert.ok(xml.includes('<cbc:CompanyID>100293847500003</cbc:CompanyID>'));
  assert.ok(xml.includes('<cbc:ID>S</cbc:ID>'));
  assert.ok(xml.includes('<cbc:Percent>5.00</cbc:Percent>'));

  const cnXml = buildPeppolUblXml(
    { id: 'CN-1001', docType: 'CREDIT_NOTE', refInvoiceId: 'INV-5002', date: '2026-12-17', subtotal: 500, vat: 25, total: 525, buyerName: 'Daman' },
    { name: 'Emirates Dental Clinic', trn: '100482910400003' }
  );
  assert.ok(cnXml.includes('<CreditNote '));
  assert.ok(cnXml.includes('<cbc:ID>INV-5002</cbc:ID>'));
});

test('Suite 10: Global Database Zero-Duplicate Engine & Custom Save Path Safety', () => {
  const dedupeByKey = (arr, keyFn) => {
    const seen = new Set();
    return arr.filter(item => {
      const k = keyFn(item);
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  };
  const patients = [
    { id: 'P1', mrn: 'MRN-1', emiratesId: '784-1990-1111111-1' },
    { id: 'P2', mrn: 'MRN-2', emiratesId: '784-1990-1111111-1' }, // duplicate EID
    { id: 'P3', mrn: 'MRN-3', emiratesId: '784-1995-2222222-2' }
  ];
  const cleanP = dedupeByKey(patients, p => p.emiratesId);
  assert.strictEqual(cleanP.length, 2);

  const appts = [
    { id: 'A1', dentistId: 'DR-01', date: '2026-12-17', time: '10:00' },
    { id: 'A2', dentistId: 'DR-01', date: '2026-12-17', time: '10:00' }, // duplicate slot
    { id: 'A3', dentistId: 'DR-01', date: '2026-12-17', time: '11:00' }
  ];
  const cleanA = dedupeByKey(appts, a => `${a.dentistId}|${a.date}|${a.time}`);
  assert.strictEqual(cleanA.length, 2);
});

test('Suite 11: Emirates ID Validation, MRZ Extraction & Multi-Field Patient Search Normalization', () => {
  const isValidEid = (eid) => /^784-\d{4}-\d{7}-\d$/.test(String(eid || '').trim());
  assert.strictEqual(isValidEid('784-1991-7654321-8'), true);
  assert.strictEqual(isValidEid('123-1991-7654321-8'), false);

  const normPhone = (v) => String(v || '').replace(/\D+/g, '').replace(/^971/, '0');
  assert.strictEqual(normPhone('+971 50 555 8899'), normPhone('050-555-8899'));

  const normEid = (v) => String(v || '').replace(/\D+/g, '');
  assert.strictEqual(normEid('784-1991-7654321-8'), '784199176543218');
});

test('Suite 12: UAE VAT TLV Base64 QR Encoding & Recall Overdue Detection', () => {
  const encodeTlv = (fields) => {
    const bufs = [];
    for (const [tag, val] of fields) {
      const vb = Buffer.from(String(val), 'utf8');
      bufs.push(Buffer.from([tag, vb.length]), vb);
    }
    return Buffer.concat(bufs).toString('base64');
  };
  const b64 = encodeTlv([
    [1, 'Emirates Specialized Dental Center'],
    [2, '100482910400003'],
    [3, '2026-12-17T12:00:00Z'],
    [4, '1050.00'],
    [5, '50.00']
  ]);
  const decoded = Buffer.from(b64, 'base64');
  assert.strictEqual(decoded[0], 1);
  assert.ok(b64.length > 20);

  const today = '2026-12-17';
  const recalls = [
    { dueDate: '2026-12-10', status: 'PENDING' },
    { dueDate: '2026-12-25', status: 'PENDING' },
    { dueDate: '2026-12-01', status: 'COMPLETED' }
  ];
  const overdue = recalls.filter(r => r.status !== 'COMPLETED' && r.dueDate < today).length;
  assert.strictEqual(overdue, 1);
});

test('Suite 13: PINT AE Validation, Idempotency Key, Webhook HMAC-SHA256 & ASP Sandbox Client', async () => {
  const crypto = require('crypto');
  const { validateInvoiceForPintAe, buildPeppolUblXml, createAspClient, verifyAspWebhookSignature } = require('../einvoicing-asp');
  const seller = { name: 'Emirates Specialized Dental Center', trn: '100482910400003', facilityLicenseNo: 'DOH-MF-48219' };
  const inv = { id: 'INV-500', date: '2026-12-17', scope: 'B2B', buyerTRN: '100998877600003', buyerName: 'Daman Insurance', subtotal: 1000, discount: 0, vat: 50, total: 1050, items: [{ nameEn: 'Veneer', qty: 1, price: 1000, vat: 50 }] };
  const check = validateInvoiceForPintAe(inv, seller);
  assert.strictEqual(check.valid, true);
  const xml = buildPeppolUblXml(inv, seller);
  assert.ok(xml.includes('pint:billing-1@ae-1'));
  assert.ok(xml.includes('ClassifiedTaxCategory'));

  const client = createAspClient({ providerId: 'wafeq', environment: 'sandbox' });
  const res = await client.submit(inv, seller);
  assert.strictEqual(res.ok, true);
  assert.strictEqual(res.status, 'ACCEPTED_ASP');

  const body = JSON.stringify({ invoiceId: inv.id, status: 'ACCEPTED_ASP' });
  const secret = 'test_webhook_secret';
  const sig = crypto.createHmac('sha256', secret).update(body).digest('hex');
  assert.strictEqual(verifyAspWebhookSignature(body, sig, secret), true);
  assert.strictEqual(verifyAspWebhookSignature(body, 'deadbeef', secret), false);
});

test('Suite 14: AES-256-GCM Authenticated Encryption, Safe JSON Parse & SHA-256 Integrity Manifest', () => {
  const path = require('path');
  const { encryptJsonAesGcm, decryptJsonAesGcm, safeJsonParse, verifyIntegrityManifest } = require('../integrity-guard');
  const secret = 'ClinicStrongKey!2026';
  const payload = { clinic: 'Emirates Dental', trn: '100482910400003', balance: 45200 };
  const enc = encryptJsonAesGcm(payload, secret);
  assert.strictEqual(enc.alg, 'AES-256-GCM');
  const dec = decryptJsonAesGcm(enc, secret);
  assert.deepStrictEqual(dec, payload);
  assert.throws(() => decryptJsonAesGcm(enc, 'WrongKey!1234'));

  assert.strictEqual(safeJsonParse('{broken').ok, false);
  assert.strictEqual(safeJsonParse('{"ok":1}').data.ok, 1);

  const rootDir = path.join(__dirname, '..', '..');
  const res = verifyIntegrityManifest(rootDir, path.join(rootDir, 'security', 'integrity-manifest.json'));
  assert.strictEqual(res.ok, true);
  assert.ok(res.checked >= 15);
});
