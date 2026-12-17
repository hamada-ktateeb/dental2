/**
 * UAE Dental Clinic Management & ERP Backend Core Engine
 * Registered & Developed by: Hamada Gomaa
 * Version: 2.0.0 (UAE MOHAP/DHA/DOH, FTA VAT 201, MoF Peppol eInvoicing, Law 2/2019 & PDPL 45/2021)
 */

const crypto = require('crypto');
const http = require('http');

const SYSTEM_META = Object.freeze({
  productNameEn: 'UAE Dental Clinic Management & ERP System',
  productNameAr: 'نظام الإمارات الطبي والمحاسبي المتكامل لعيادات الأسنان',
  registeredTo: 'Hamada Gomaa',
  developedBy: 'Hamada Gomaa',
  version: '2.0.0'
});

const RBAC_MATRIX = {
  OWNER:            { all: ['view','create','edit','approve','export'] },
  GM:               { all: ['view','create','edit','approve','export'] },
  CFO:              { accounting: ['view','create','edit','approve','export'], billing: ['view','create','edit','approve','export'], payroll: ['view','approve','export'], audit: ['view','export'], reports: ['view','export'] },
  MEDICAL_DIRECTOR: { emr: ['view','create','edit','approve'], dental_chart: ['view','create','edit'], appointments: ['view','create','edit'], labs: ['view','create','edit'], hie: ['view','create'], audit: ['view'] },
  DENTIST:          { emr: ['view','create','edit'], dental_chart: ['view','create','edit'], appointments: ['view','edit'], labs: ['view','create'], billing: ['view'] },
  NURSE:            { emr: ['view','create'], dental_chart: ['view'], appointments: ['view','edit'], inventory: ['view'] },
  RECEPTIONIST:     { emr: ['view','create'], appointments: ['view','create','edit'], billing: ['view','create'] },
  ACCOUNTANT:       { accounting: ['view','create','export'], billing: ['view','create','export'], payroll: ['view','create'], inventory: ['view'], labs: ['view'], reports: ['view','export'] },
  INSURANCE_OFFICER:{ insurance: ['view','create','edit','export'], billing: ['view'], emr: ['view'] },
  INVENTORY_OFFICER:{ inventory: ['view','create','edit','export'] },
  HR_OFFICER:       { hr: ['view','create','edit'], payroll: ['view','create','export'] },
  IT_ADMIN:         { security: ['view','create','edit'], cctv: ['view','create'], hie: ['view','create'], audit: ['view'] },
  AUDITOR:          { accounting: ['view','export'], billing: ['view','export'], audit: ['view','export'], reports: ['view','export'] }
};

class DentalERPEngine {
  constructor(options = {}) {
    this.meta = SYSTEM_META;
    this.mode = options.mode || 'PRODUCTION';
    this.org = {
      nameAr: 'مجموعة الإمارات لطب الأسنان التخصصي',
      nameEn: 'Emirates Specialized Dental Group',
      registeredDeveloper: 'Hamada Gomaa',
      trn: '100482910400003',
      healthAuthority: 'DOH',
      currency: 'AED'
    };
    this.branches = [
      { id: 'BR-AUH', code: 'AUH-01', nameAr: 'فرع أبوظبي - البطين', nameEn: 'Abu Dhabi - Al Bateen', emirate: 'Abu Dhabi', authority: 'DOH', hie: 'MALAFFI' },
      { id: 'BR-DXB', code: 'DXB-01', nameAr: 'فرع دبي - مارينا', nameEn: 'Dubai - Marina', emirate: 'Dubai', authority: 'DHA', hie: 'NABIDH' },
      { id: 'BR-SHJ', code: 'SHJ-01', nameAr: 'فرع الشارقة - المجاز', nameEn: 'Sharjah - Al Majaz', emirate: 'Sharjah', authority: 'MOHAP', hie: 'RIAYATI' }
    ];
    this.departments = [
      { id: 'DEPT-IMP', nameAr: 'زراعة وجراحة الأسنان', nameEn: 'Implantology & Oral Surgery' },
      { id: 'DEPT-COS', nameAr: 'تجميل الأسنان والتركيبات', nameEn: 'Cosmetic & Prosthodontics' },
      { id: 'DEPT-END', nameAr: 'علاج العصب والتقويم', nameEn: 'Endodontics & Orthodontics' },
      { id: 'DEPT-PED', nameAr: 'طب أسنان الأطفال والوقاية', nameEn: 'Pediatric & Preventive Dentistry' }
    ];
    this.accounts = [
      { code: '1010', nameEn: 'Cash on Hand', nameAr: 'الصندوق النقدي', type: 'ASSET' },
      { code: '1020', nameEn: 'Bank - FAB Operating', nameAr: 'البنك - أبوظبي الأول', type: 'ASSET' },
      { code: '1110', nameEn: 'Accounts Receivable - Patients', nameAr: 'ذمم المرضى المدينة', type: 'ASSET' },
      { code: '1120', nameEn: 'Accounts Receivable - Insurance', nameAr: 'ذمم شركات التأمين', type: 'ASSET' },
      { code: '1150', nameEn: 'Input VAT Recoverable (FTA)', nameAr: 'ضريبة المدخلات القابلة للاسترداد', type: 'ASSET' },
      { code: '1210', nameEn: 'Medical Inventory', nameAr: 'مخزون المواد الطبية', type: 'ASSET' },
      { code: '2010', nameEn: 'Accounts Payable - Suppliers', nameAr: 'ذمم الموردين الدائنة', type: 'LIABILITY' },
      { code: '2020', nameEn: 'Accounts Payable - Dental Labs', nameAr: 'ذمم المختبرات الخارجية', type: 'LIABILITY' },
      { code: '2110', nameEn: 'Output VAT Payable (FTA)', nameAr: 'ضريبة المخرجات المستحقة', type: 'LIABILITY' },
      { code: '2210', nameEn: 'Accrued Salaries & Commissions', nameAr: 'الرواتب والعمولات المستحقة', type: 'LIABILITY' },
      { code: '3010', nameEn: 'Owner Equity', nameAr: 'حقوق الملكية', type: 'EQUITY' },
      { code: '4010', nameEn: 'Dental Clinical Revenue', nameAr: 'إيرادات الخدمات العلاجية', type: 'REVENUE' },
      { code: '4020', nameEn: 'Cosmetic Dental Revenue', nameAr: 'إيرادات التجميل والفينير', type: 'REVENUE' },
      { code: '5010', nameEn: 'External Dental Lab Expense', nameAr: 'مصروفات المختبرات الخارجية', type: 'EXPENSE' },
      { code: '5020', nameEn: 'Medical Consumables Expense', nameAr: 'مصروفات المواد الطبية', type: 'EXPENSE' },
      { code: '5110', nameEn: 'Salaries & Doctor Commissions', nameAr: 'الرواتب وعمولات الأطباء', type: 'EXPENSE' },
      { code: '5210', nameEn: 'Clinic Operating Expenses', nameAr: 'المصروفات التشغيلية والإيجار', type: 'EXPENSE' }
    ];
    this.patients = [];
    this.appointments = [];
    this.invoices = [];
    this.creditNotes = [];
    this.payments = [];
    this.journalEntries = [];
    this.inventory = [];
    this.labOrders = [];
    this.payrollRuns = [];
    this.auditLogs = [];
    this.alerts = [];
    this.seq = { mrn: 1000, inv: 5000, cn: 6000, je: 9000, rec: 7000, lab: 3000 };
  }

  checkPermission(role, moduleName, action) {
    const rule = RBAC_MATRIX[role];
    if (!rule) return false;
    if (rule.all && rule.all.includes(action)) return true;
    const modRule = rule[moduleName];
    return Array.isArray(modRule) && modRule.includes(action);
  }

  requirePermission(actor, moduleName, action) {
    if (!this.checkPermission(actor.role, moduleName, action)) {
      this._addAlert('RBAC_VIOLATION', `Unauthorized ${action} on ${moduleName} by ${actor.name} (${actor.role})`);
      const err = new Error(`Forbidden: role ${actor.role} lacks ${action} on ${moduleName}`);
      err.statusCode = 403;
      throw err;
    }
  }

  _audit(actor, action, entityType, entityId, details = {}) {
    const entry = Object.freeze({
      id: `AUD-${this.auditLogs.length + 1}`,
      timestamp: new Date().toISOString(),
      userId: actor.id,
      userName: actor.name,
      role: actor.role,
      action,
      entityType,
      entityId,
      details
    });
    this.auditLogs.push(entry);
    return entry;
  }

  _addAlert(type, message, severity = 'HIGH') {
    this.alerts.push({ id: `ALT-${this.alerts.length + 1}`, type, message, severity, createdAt: new Date().toISOString() });
  }

  deleteAuditLog() {
    throw new Error('Compliance Error: Audit logs are immutable and cannot be deleted.');
  }

  deleteFinalizedInvoice(invoiceId) {
    const inv = this.invoices.find(i => i.id === invoiceId);
    if (inv && inv.isFinalized) {
      throw new Error('Compliance Error: Finalized invoices cannot be deleted. Issue a Credit Note instead.');
    }
  }

  createPatient(actor, data) {
    this.requirePermission(actor, 'emr', 'create');
    const duplicate = this.patients.find(p =>
      (data.emiratesId && p.emiratesId === data.emiratesId) ||
      (p.phone === data.phone && p.fullNameEn.toLowerCase() === data.fullNameEn.toLowerCase())
    );
    if (duplicate) {
      const err = new Error(`Duplicate patient detected (MRN: ${duplicate.mrn})`);
      err.statusCode = 409;
      throw err;
    }
    this.seq.mrn += 1;
    const patient = {
      id: crypto.randomUUID(),
      mrn: `MRN-${this.seq.mrn}`,
      branchId: data.branchId || 'BR-AUH',
      fullNameAr: data.fullNameAr,
      fullNameEn: data.fullNameEn,
      dob: data.dob,
      gender: data.gender,
      nationality: data.nationality || 'UAE',
      emiratesId: data.emiratesId || null,
      phone: data.phone,
      allergies: data.allergies || [],
      chronicConditions: data.chronicConditions || [],
      prescriptions: [],
      createdAt: new Date().toISOString()
    };
    this.patients.push(patient);
    this._audit(actor, 'CREATE_PATIENT', 'PATIENT', patient.mrn, { emiratesId: patient.emiratesId });
    return patient;
  }

  // Enhanced Appointment Scheduler: Department + Doctor + Date + Time + Duration overlap check
  getAvailableSlots({ dentistId, date, durationMin = 30 }) {
    const slots = [];
    for (let h = 9; h < 21; h++) {
      for (const m of [0, 30]) {
        const hh = String(h).padStart(2, '0');
        const mm = String(m).padStart(2, '0');
        const startIso = `${date}T${hh}:${mm}:00Z`;
        const startMs = new Date(startIso).getTime();
        const endMs = startMs + durationMin * 60000;
        const busy = this.appointments.some(a =>
          a.dentistId === dentistId &&
          a.status !== 'CANCELLED' && a.status !== 'NO_SHOW' &&
          startMs < new Date(a.endTime).getTime() &&
          endMs > new Date(a.startTime).getTime()
        );
        slots.push({ time: `${hh}:${mm}`, available: !busy });
      }
    }
    return slots;
  }

  bookAppointment(actor, data) {
    this.requirePermission(actor, 'appointments', 'create');
    const start = new Date(data.startTime).getTime();
    const durationMin = data.durationMin || 30;
    const end = start + durationMin * 60000;
    const conflict = this.appointments.find(a =>
      a.dentistId === data.dentistId &&
      a.status !== 'CANCELLED' && a.status !== 'NO_SHOW' &&
      start < new Date(a.endTime).getTime() &&
      end > new Date(a.startTime).getTime()
    );
    if (conflict) {
      const err = new Error(`Appointment conflict with ${conflict.id} for dentist ${data.dentistId}`);
      err.statusCode = 409;
      throw err;
    }
    const appt = {
      id: `APT-${this.appointments.length + 101}`,
      branchId: data.branchId || 'BR-AUH',
      departmentId: data.departmentId || 'DEPT-IMP',
      patientId: data.patientId,
      dentistId: data.dentistId,
      serviceName: data.serviceName,
      startTime: new Date(start).toISOString(),
      endTime: new Date(end).toISOString(),
      durationMin,
      status: 'SCHEDULED'
    };
    this.appointments.push(appt);
    this._audit(actor, 'BOOK_APPOINTMENT', 'APPOINTMENT', appt.id, { dentistId: appt.dentistId, departmentId: appt.departmentId });
    return appt;
  }

  postJournalEntry(actor, { branchId, sourceModule, sourceId, description, lines }) {
    const totalDebit = Number(lines.reduce((s, l) => s + Number(l.debit || 0), 0).toFixed(2));
    const totalCredit = Number(lines.reduce((s, l) => s + Number(l.credit || 0), 0).toFixed(2));
    if (totalDebit <= 0 || totalDebit !== totalCredit) {
      throw new Error(`Unbalanced Journal Entry: debit=${totalDebit}, credit=${totalCredit}`);
    }
    this.seq.je += 1;
    const je = Object.freeze({
      id: `JE-${this.seq.je}`,
      date: new Date().toISOString().slice(0, 10),
      branchId: branchId || 'BR-AUH',
      sourceModule,
      sourceId,
      description,
      totalDebit,
      totalCredit,
      lines: Object.freeze(lines.map(l => Object.freeze({ ...l }))),
      isImmutable: true
    });
    this.journalEntries.push(je);
    return je;
  }

  issueInvoice(actor, data) {
    this.requirePermission(actor, 'billing', 'create');
    let subtotal = 0, vatTotal = 0, cosmeticRev = 0, clinicalRev = 0;

    const evaluatedItems = data.items.map(item => {
      const lineSub = Number((item.qty * item.unitPrice).toFixed(2));
      const vatRate = item.vatTreatment === 'STANDARD_5' ? 0.05 : 0;
      const lineVat = Number((lineSub * vatRate).toFixed(2));
      subtotal += lineSub;
      vatTotal += lineVat;
      if (item.vatTreatment === 'STANDARD_5') cosmeticRev += lineSub;
      else clinicalRev += lineSub;
      return { ...item, lineSub, vatRate: vatRate * 100, lineVat, lineTotal: Number((lineSub + lineVat).toFixed(2)) };
    });

    const discount = Number((data.discount || 0).toFixed(2));
    if (subtotal > 0 && discount / subtotal > 0.2) {
      this._addAlert('UNUSUAL_DISCOUNT', `Discount of AED ${discount} (>20%) applied by ${actor.name}`);
    }
    const grandTotal = Number((subtotal - discount + vatTotal).toFixed(2));
    this.seq.inv += 1;
    const invNumber = `INV-${this.seq.inv}`;
    const scope = data.transactionScope || 'B2C';

    const peppolPayload = scope === 'B2B' || scope === 'B2G' ? {
      standard: 'PEPPOL_BIS_3.0_UAE',
      profileId: 'urn:fdc:peppol.eu:2017:poacc:billing:01:1.0',
      supplierTRN: this.org.trn,
      buyerTRN: data.buyerTRN || 'REQUIRED_FOR_B2B',
      invoiceNumber: invNumber,
      currency: 'AED',
      taxExclusiveAmount: Number((subtotal - discount).toFixed(2)),
      taxAmount: Number(vatTotal.toFixed(2)),
      payableAmount: grandTotal,
      aspStatus: 'READY_FOR_ASP_TRANSMISSION'
    } : null;

    const arAccount = data.payerType === 'INSURANCE' ? '1120' : '1110';
    const jeLines = [{ account: arAccount, debit: grandTotal, credit: 0 }];
    if (clinicalRev > 0) jeLines.push({ account: '4010', debit: 0, credit: Number(clinicalRev.toFixed(2)) });
    if (cosmeticRev > 0) jeLines.push({ account: '4020', debit: 0, credit: Number(cosmeticRev.toFixed(2)) });
    if (vatTotal > 0) jeLines.push({ account: '2110', debit: 0, credit: Number(vatTotal.toFixed(2)) });
    if (discount > 0) jeLines.push({ account: '4010', debit: discount, credit: 0 });

    const je = this.postJournalEntry(actor, {
      branchId: data.branchId,
      sourceModule: 'INVOICE',
      sourceId: invNumber,
      description: `Invoice ${invNumber} (${scope})`,
      lines: jeLines
    });

    const invoice = {
      id: invNumber,
      branchId: data.branchId || 'BR-AUH',
      patientId: data.patientId,
      dentistId: data.dentistId,
      transactionScope: scope,
      payerType: data.payerType || 'PATIENT',
      items: evaluatedItems,
      clinicalRev: Number(clinicalRev.toFixed(2)),
      cosmeticRev: Number(cosmeticRev.toFixed(2)),
      subtotal: Number(subtotal.toFixed(2)),
      discount,
      vatTotal: Number(vatTotal.toFixed(2)),
      grandTotal,
      paid: 0,
      status: 'ISSUED',
      journalEntryId: je.id,
      einvoiceStatus: peppolPayload ? 'PENDING_ASP' : 'NOT_APPLICABLE_B2C',
      peppolPayload,
      isFinalized: true
    };
    this.invoices.push(invoice);
    this._audit(actor, 'ISSUE_INVOICE', 'INVOICE', invNumber, { grandTotal, vatTotal, scope });
    return invoice;
  }

  // FTA-Compliant Tax Credit Note (Reverses Revenue, VAT, and AR without deleting invoice)
  issueCreditNote(actor, { invoiceId, reason }) {
    this.requirePermission(actor, 'billing', 'create');
    const inv = this.invoices.find(i => i.id === invoiceId);
    if (!inv) throw new Error('Invoice not found');
    if (inv.status === 'CREDITED') throw new Error('Invoice already credited');
    this.seq.cn += 1;
    const cnId = `CN-${this.seq.cn}`;
    const arAcc = inv.payerType === 'INSURANCE' ? '1120' : '1110';
    const lines = [{ account: arAcc, debit: 0, credit: inv.grandTotal }];
    if (inv.clinicalRev > 0) lines.push({ account: '4010', debit: inv.clinicalRev, credit: 0 });
    if (inv.cosmeticRev > 0) lines.push({ account: '4020', debit: inv.cosmeticRev, credit: 0 });
    if (inv.vatTotal > 0) lines.push({ account: '2110', debit: inv.vatTotal, credit: 0 });
    if (inv.discount > 0) lines.push({ account: '4010', debit: 0, credit: inv.discount });

    const je = this.postJournalEntry(actor, {
      branchId: inv.branchId,
      sourceModule: 'CREDIT_NOTE',
      sourceId: cnId,
      description: `FTA Tax Credit Note ${cnId} reversing ${inv.id}: ${reason}`,
      lines
    });
    inv.status = 'CREDITED';
    const cn = { id: cnId, invoiceId: inv.id, reason, amount: inv.grandTotal, vatReversed: inv.vatTotal, journalEntryId: je.id };
    this.creditNotes.push(cn);
    this._audit(actor, 'ISSUE_CREDIT_NOTE', 'CREDIT_NOTE', cnId, { invoiceId: inv.id, reason });
    return cn;
  }

  // UAE FTA VAT 201 Return Summary
  getVat201Return() {
    const activeInvs = this.invoices.filter(i => i.status !== 'CREDITED');
    const standardSupplies = Number(activeInvs.reduce((s, i) => s + i.cosmeticRev, 0).toFixed(2));
    const zeroRatedSupplies = Number(activeInvs.reduce((s, i) => s + i.clinicalRev, 0).toFixed(2));
    const outputVat = Number(activeInvs.reduce((s, i) => s + i.vatTotal, 0).toFixed(2));
    const tb = this.getTrialBalance();
    const inputVatRow = tb.rows.find(r => r.code === '1150');
    const inputVat = inputVatRow ? Number((inputVatRow.debit - inputVatRow.credit).toFixed(2)) : 0;
    return {
      trn: this.org.trn,
      standardRatedSuppliesAed: standardSupplies,
      outputVatAed: outputVat,
      zeroRatedHealthcareAed: zeroRatedSupplies,
      recoverableInputVatAed: inputVat,
      netVatPayableAed: Number((outputVat - inputVat).toFixed(2))
    };
  }

  recordPayment(actor, { invoiceId, amount, method = 'CARD' }) {
    this.requirePermission(actor, 'billing', 'create');
    const inv = this.invoices.find(i => i.id === invoiceId);
    if (!inv) throw new Error('Invoice not found');
    const amt = Number(amount.toFixed(2));
    inv.paid = Number((inv.paid + amt).toFixed(2));
    inv.status = inv.paid >= inv.grandTotal ? 'PAID' : 'PARTIALLY_PAID';

    const debitAcc = method === 'CASH' ? '1010' : '1020';
    const creditAcc = method === 'INSURANCE_SETTLEMENT' ? '1120' : '1110';
    this.seq.rec += 1;
    const recId = `REC-${this.seq.rec}`;
    const je = this.postJournalEntry(actor, {
      branchId: inv.branchId,
      sourceModule: 'PAYMENT',
      sourceId: recId,
      description: `Receipt ${recId} for ${inv.id} via ${method}`,
      lines: [
        { account: debitAcc, debit: amt, credit: 0 },
        { account: creditAcc, debit: 0, credit: amt }
      ]
    });
    const receipt = { id: recId, invoiceId: inv.id, amount: amt, method, journalEntryId: je.id };
    this.payments.push(receipt);
    this._audit(actor, 'RECORD_PAYMENT', 'PAYMENT', recId, { invoiceId, amount: amt, method });
    return receipt;
  }

  receiveInventoryPurchase(actor, { branchId, sku, nameEn, batchNo, expiryDate, qty, unitCost, vatApplicable = true }) {
    this.requirePermission(actor, 'inventory', 'create');
    const netCost = Number((qty * unitCost).toFixed(2));
    const inputVat = vatApplicable ? Number((netCost * 0.05).toFixed(2)) : 0;
    const totalPayable = Number((netCost + inputVat).toFixed(2));
    const batch = { id: `BAT-${this.inventory.length + 1}`, branchId, sku, nameEn, batchNo, expiryDate, qty, unitCost };
    this.inventory.push(batch);

    const lines = [{ account: '1210', debit: netCost, credit: 0 }];
    if (inputVat > 0) lines.push({ account: '1150', debit: inputVat, credit: 0 });
    lines.push({ account: '2010', debit: 0, credit: totalPayable });

    const je = this.postJournalEntry(actor, {
      branchId,
      sourceModule: 'PURCHASE',
      sourceId: batch.id,
      description: `Inventory receipt ${sku} batch ${batchNo}`,
      lines
    });
    this._audit(actor, 'RECEIVE_PURCHASE', 'INVENTORY', batch.id, { netCost, inputVat });
    return { batch, journalEntryId: je.id };
  }

  createLabOrder(actor, { branchId, labName, patientId, dentistId, prosthesisType, fdiTeeth, costAed }) {
    this.requirePermission(actor, 'labs', 'create');
    this.seq.lab += 1;
    const caseNo = `LAB-${this.seq.lab}`;
    const cost = Number(costAed.toFixed(2));
    const je = this.postJournalEntry(actor, {
      branchId,
      sourceModule: 'LAB',
      sourceId: caseNo,
      description: `Dental lab case ${caseNo} (${prosthesisType}) - ${labName}`,
      lines: [
        { account: '5010', debit: cost, credit: 0 },
        { account: '2020', debit: 0, credit: cost }
      ]
    });
    const order = { id: caseNo, branchId, labName, patientId, dentistId, prosthesisType, fdiTeeth, costAed: cost, status: 'SENT', journalEntryId: je.id };
    this.labOrders.push(order);
    this._audit(actor, 'CREATE_LAB_ORDER', 'LAB_ORDER', caseNo, { cost });
    return order;
  }

  runDoctorCommissionPayroll(actor, { branchId, dentistId, baseSalary, commissionPct }) {
    this.requirePermission(actor, 'payroll', 'create');
    const collectedForDentist = this.invoices
      .filter(i => i.dentistId === dentistId && i.status !== 'CREDITED')
      .reduce((sum, i) => sum + i.paid, 0);
    const commission = Number((collectedForDentist * (commissionPct / 100)).toFixed(2));
    const totalPay = Number((baseSalary + commission).toFixed(2));
    const runId = `PAY-${this.payrollRuns.length + 1}`;
    const je = this.postJournalEntry(actor, {
      branchId,
      sourceModule: 'PAYROLL',
      sourceId: runId,
      description: `Payroll & commission accrual for ${dentistId}`,
      lines: [
        { account: '5110', debit: totalPay, credit: 0 },
        { account: '2210', debit: 0, credit: totalPay }
      ]
    });
    const run = { id: runId, dentistId, collectedRevenue: collectedForDentist, baseSalary, commission, totalPay, journalEntryId: je.id };
    this.payrollRuns.push(run);
    this._audit(actor, 'RUN_PAYROLL', 'PAYROLL', runId, { totalPay, commission });
    return run;
  }

  getTrialBalance() {
    const totals = {};
    for (const acc of this.accounts) totals[acc.code] = { ...acc, debit: 0, credit: 0 };
    for (const je of this.journalEntries) {
      for (const line of je.lines) {
        totals[line.account].debit = Number((totals[line.account].debit + line.debit).toFixed(2));
        totals[line.account].credit = Number((totals[line.account].credit + line.credit).toFixed(2));
      }
    }
    const rows = Object.values(totals).filter(r => r.debit > 0 || r.credit > 0);
    const sumDebit = Number(rows.reduce((s, r) => s + r.debit, 0).toFixed(2));
    const sumCredit = Number(rows.reduce((s, r) => s + r.credit, 0).toFixed(2));
    return { rows, sumDebit, sumCredit, balanced: sumDebit === sumCredit };
  }

  toFhirPatient(patientId) {
    const p = this.patients.find(x => x.id === patientId);
    if (!p) throw new Error('Patient not found');
    return {
      resourceType: 'Patient',
      meta: { profile: ['http://uae-hie.staging/StructureDefinition/uae-dental-patient'] },
      identifier: [
        { system: 'urn:clinic:mrn', value: p.mrn },
        ...(p.emiratesId ? [{ system: 'urn:oid:2.16.784.1.1', value: p.emiratesId }] : [])
      ],
      name: [{ use: 'official', text: p.fullNameEn }, { use: 'usual', text: p.fullNameAr }],
      gender: p.gender.toLowerCase(),
      birthDate: p.dob,
      telecom: [{ system: 'phone', value: p.phone }]
    };
  }
}

if (require.main === module) {
  const path = require('path');
  const { MOF_ACCREDITED_ASPS, validateInvoiceForPintAe, buildPeppolUblXml, createAspClient, verifyAspWebhookSignature } = require('./einvoicing-asp');
  const { applySecurityHeaders, safeJsonParse, readBodyLimited, verifyIntegrityManifest } = require('./integrity-guard');
  const engine = new DentalERPEngine({ mode: 'SANDBOX_DEMO' });
  const rootDir = path.join(__dirname, '..');
  const manifestPath = path.join(rootDir, 'security', 'integrity-manifest.json');
  const integrityBoot = verifyIntegrityManifest(rootDir, manifestPath);

  const server = http.createServer(async (req, res) => {
    applySecurityHeaders(res);
    res.setHeader('Content-Type', 'application/json');
    try {
      if (req.url === '/api/v1/health') {
        res.end(JSON.stringify({ status: 'OK', registeredTo: SYSTEM_META.registeredTo, version: SYSTEM_META.version, currency: 'AED', integrityOk: integrityBoot.ok }));
      } else if (req.url === '/api/v1/security/integrity') {
        res.end(JSON.stringify(verifyIntegrityManifest(rootDir, manifestPath)));
      } else if (req.url === '/api/v1/accounting/trial-balance') {
        res.end(JSON.stringify(engine.getTrialBalance()));
      } else if (req.url === '/api/v1/tax/vat-201') {
        res.end(JSON.stringify(engine.getVat201Return()));
      } else if (req.url === '/api/v1/asp/providers') {
        res.end(JSON.stringify({ providers: MOF_ACCREDITED_ASPS }));
      } else if (req.method === 'POST' && req.url === '/api/v1/asp/validate-xml') {
        const raw = await readBodyLimited(req);
        const parsed = safeJsonParse(raw);
        if (!parsed.ok) { res.statusCode = 400; return res.end(JSON.stringify({ error: 'INVALID_JSON' })); }
        const { invoice, seller } = parsed.data || {};
        const check = validateInvoiceForPintAe(invoice, seller);
        res.end(JSON.stringify({ ...check, xml: check.valid ? buildPeppolUblXml(invoice, seller) : null }));
      } else if (req.method === 'POST' && req.url === '/api/v1/asp/submit') {
        const raw = await readBodyLimited(req);
        const parsed = safeJsonParse(raw);
        if (!parsed.ok) { res.statusCode = 400; return res.end(JSON.stringify({ error: 'INVALID_JSON' })); }
        const { invoice, seller, config } = parsed.data || {};
        const client = createAspClient(config || {});
        res.end(JSON.stringify(await client.submit(invoice, seller)));
      } else if (req.method === 'POST' && req.url === '/api/v1/asp/webhook') {
        const raw = await readBodyLimited(req);
        const ok = verifyAspWebhookSignature(raw, req.headers['x-asp-signature'], process.env.ASP_WEBHOOK_SECRET || '');
        res.statusCode = ok ? 200 : 401;
        res.end(JSON.stringify({ verified: ok }));
      } else {
        res.statusCode = 404;
        res.end(JSON.stringify({ error: 'Not found' }));
      }
    } catch (err) {
      res.statusCode = err?.message === 'PAYLOAD_TOO_LARGE' ? 413 : 500;
      res.end(JSON.stringify({ error: err?.message === 'PAYLOAD_TOO_LARGE' ? 'PAYLOAD_TOO_LARGE' : 'INTERNAL_ERROR' }));
    }
  });
  const PORT = process.env.PORT || 4000;
  server.listen(PORT, '127.0.0.1', () => console.log(`UAE Dental ERP v${SYSTEM_META.version} (Integrity: ${integrityBoot.ok ? 'VERIFIED' : 'ALERT'}) listening on 127.0.0.1:${PORT}`));
}

module.exports = { DentalERPEngine, RBAC_MATRIX, SYSTEM_META };
