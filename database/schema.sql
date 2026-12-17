-- ============================================================================
-- UAE Dental Clinic Management & ERP System (Multi-Tenant SaaS)
-- Target DBMS: PostgreSQL 16+ (UAE Data Residency Compliant)
-- Compliance: UAE Federal Law No. 2/2019 (ICT in Health), PDPL 45/2021,
--             FTA VAT Law, UAE MoF eInvoicing (Peppol/ASP Ready)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================================
-- 1. MULTI-TENANT SAAS, BRANCHES & RBAC
-- ============================================================================
CREATE TABLE organizations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name_ar TEXT NOT NULL,
    name_en TEXT NOT NULL,
    trn VARCHAR(15) NOT NULL UNIQUE, -- UAE Tax Registration Number (15 digits)
    trade_license_no VARCHAR(64) NOT NULL,
    health_authority VARCHAR(16) NOT NULL CHECK (health_authority IN ('DOH','DHA','MOHAP')),
    facility_license_no VARCHAR(64) NOT NULL,
    base_currency CHAR(3) NOT NULL DEFAULT 'AED',
    environment_mode VARCHAR(16) NOT NULL DEFAULT 'PRODUCTION' CHECK (environment_mode IN ('PRODUCTION','SANDBOX_DEMO')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE branches (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id),
    code VARCHAR(16) NOT NULL,
    name_ar TEXT NOT NULL,
    name_en TEXT NOT NULL,
    emirate VARCHAR(32) NOT NULL CHECK (emirate IN ('Abu Dhabi','Dubai','Sharjah','Ajman','Umm Al Quwain','Ras Al Khaimah','Fujairah')),
    health_authority VARCHAR(16) NOT NULL CHECK (health_authority IN ('DOH','DHA','MOHAP')),
    hie_platform VARCHAR(16) NOT NULL CHECK (hie_platform IN ('MALAFFI','NABIDH','RIAYATI')),
    phone VARCHAR(32),
    address_ar TEXT,
    address_en TEXT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    UNIQUE(organization_id, code)
);

CREATE TABLE roles (
    id SMALLSERIAL PRIMARY KEY,
    code VARCHAR(32) NOT NULL UNIQUE,
    name_ar TEXT NOT NULL,
    name_en TEXT NOT NULL
);

INSERT INTO roles (code, name_ar, name_en) VALUES
('OWNER', 'مالك العيادة', 'Clinic Owner'),
('GM', 'المدير العام', 'General Manager'),
('CFO', 'المدير المالي', 'Chief Financial Officer'),
('MEDICAL_DIRECTOR', 'المدير الطبي', 'Medical Director'),
('DENTIST', 'طبيب الأسنان', 'Dentist'),
('NURSE', 'الممرض', 'Dental Nurse'),
('RECEPTIONIST', 'موظف الاستقبال', 'Receptionist'),
('ACCOUNTANT', 'المحاسب', 'Accountant'),
('INSURANCE_OFFICER', 'مسؤول التأمين', 'Insurance Officer'),
('INVENTORY_OFFICER', 'مسؤول المخزون', 'Inventory Officer'),
('HR_OFFICER', 'مسؤول الموارد البشرية', 'HR Officer'),
('IT_ADMIN', 'مسؤول تقنية المعلومات', 'IT Administrator'),
('AUDITOR', 'مدقق الحسابات', 'External/Internal Auditor');

CREATE TABLE role_permissions (
    role_id SMALLINT NOT NULL REFERENCES roles(id),
    module VARCHAR(48) NOT NULL,
    can_view BOOLEAN NOT NULL DEFAULT FALSE,
    can_create BOOLEAN NOT NULL DEFAULT FALSE,
    can_edit BOOLEAN NOT NULL DEFAULT FALSE,
    can_approve BOOLEAN NOT NULL DEFAULT FALSE,
    can_export BOOLEAN NOT NULL DEFAULT FALSE,
    PRIMARY KEY (role_id, module)
);

CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id),
    default_branch_id UUID REFERENCES branches(id),
    role_id SMALLINT NOT NULL REFERENCES roles(id),
    full_name_ar TEXT NOT NULL,
    full_name_en TEXT NOT NULL,
    email VARCHAR(160) NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    mfa_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    mfa_secret_encrypted TEXT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    last_login_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- 2. HR, DOCTORS, LICENSES, PAYROLL & COMMISSIONS
-- ============================================================================
CREATE TABLE staff_profiles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID UNIQUE REFERENCES users(id),
    organization_id UUID NOT NULL REFERENCES organizations(id),
    branch_id UUID NOT NULL REFERENCES branches(id),
    employee_code VARCHAR(32) NOT NULL UNIQUE,
    staff_type VARCHAR(24) NOT NULL CHECK (staff_type IN ('DENTIST','NURSE','ADMIN','FINANCE','RECEPTION','LAB_TECH')),
    specialty_ar TEXT,
    specialty_en TEXT,
    qualifications TEXT,
    license_authority VARCHAR(16) CHECK (license_authority IN ('DOH','DHA','MOHAP')),
    license_number VARCHAR(64),
    license_expiry_date DATE,
    contract_start DATE NOT NULL,
    contract_end DATE,
    base_salary_aed NUMERIC(12,2) NOT NULL DEFAULT 0,
    allowances_aed NUMERIC(12,2) NOT NULL DEFAULT 0,
    commission_rate_pct NUMERIC(5,2) NOT NULL DEFAULT 0, -- e.g. 25.00%
    commission_basis VARCHAR(24) NOT NULL DEFAULT 'COLLECTED_REVENUE' CHECK (commission_basis IN ('COLLECTED_REVENUE','BILLED_REVENUE','NET_PROFIT')),
    is_active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE payroll_runs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id),
    branch_id UUID NOT NULL REFERENCES branches(id),
    period_month CHAR(7) NOT NULL, -- YYYY-MM
    total_base_aed NUMERIC(14,2) NOT NULL DEFAULT 0,
    total_commissions_aed NUMERIC(14,2) NOT NULL DEFAULT 0,
    total_deductions_aed NUMERIC(14,2) NOT NULL DEFAULT 0,
    net_payable_aed NUMERIC(14,2) NOT NULL DEFAULT 0,
    status VARCHAR(16) NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT','APPROVED','POSTED','PAID')),
    journal_entry_id UUID,
    created_by UUID NOT NULL REFERENCES users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- 3. PATIENTS & EMR (Electronic Medical Records)
-- ============================================================================
CREATE TABLE patients (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id),
    primary_branch_id UUID NOT NULL REFERENCES branches(id),
    mrn VARCHAR(32) NOT NULL UNIQUE, -- Medical Record Number
    full_name_ar TEXT NOT NULL,
    full_name_en TEXT NOT NULL,
    date_of_birth DATE NOT NULL,
    gender VARCHAR(12) NOT NULL CHECK (gender IN ('MALE','FEMALE')),
    nationality VARCHAR(64) NOT NULL,
    emirates_id VARCHAR(20) UNIQUE, -- 784-YYYY-NNNNNNN-C (nullable if tourist/newborn)
    phone VARCHAR(32) NOT NULL,
    email VARCHAR(160),
    emergency_contact_name TEXT,
    emergency_contact_phone VARCHAR(32),
    medical_history JSONB NOT NULL DEFAULT '{}'::jsonb,
    family_history TEXT,
    allergies JSONB NOT NULL DEFAULT '[]'::jsonb,
    chronic_conditions JSONB NOT NULL DEFAULT '[]'::jsonb,
    current_medications JSONB NOT NULL DEFAULT '[]'::jsonb,
    dental_history TEXT,
    consent_data_processing BOOLEAN NOT NULL DEFAULT FALSE,
    is_demo_record BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_patients_search ON patients (organization_id, phone, full_name_en, full_name_ar);

CREATE TABLE patient_attachments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    patient_id UUID NOT NULL REFERENCES patients(id),
    visit_id UUID,
    category VARCHAR(32) NOT NULL CHECK (category IN ('XRAY','PANORAMA','CBCT','BEFORE_AFTER','CONSENT','PDF_REPORT')),
    file_name TEXT NOT NULL,
    storage_key_encrypted TEXT NOT NULL,
    sha256_checksum CHAR(64) NOT NULL,
    uploaded_by UUID NOT NULL REFERENCES users(id),
    uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- 4. FDI DENTAL CHART, PROCEDURES & TREATMENT PLANS
-- ============================================================================
CREATE TABLE services_catalog (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id),
    code VARCHAR(32) NOT NULL,
    cdt_code VARCHAR(16), -- Dental procedure code for insurance/FHIR
    name_ar TEXT NOT NULL,
    name_en TEXT NOT NULL,
    specialty VARCHAR(48) NOT NULL,
    default_duration_min SMALLINT NOT NULL DEFAULT 30,
    price_aed NUMERIC(12,2) NOT NULL,
    vat_treatment VARCHAR(24) NOT NULL CHECK (vat_treatment IN ('ZERO_RATED','STANDARD_5','EXEMPT','OUT_OF_SCOPE')),
    vat_reason TEXT NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    UNIQUE(organization_id, code)
);

CREATE TABLE dental_chart_entries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    patient_id UUID NOT NULL REFERENCES patients(id),
    branch_id UUID NOT NULL REFERENCES branches(id),
    dentist_id UUID NOT NULL REFERENCES staff_profiles(id),
    dentition_type VARCHAR(16) NOT NULL CHECK (dentition_type IN ('PERMANENT','PRIMARY')),
    fdi_tooth_number SMALLINT NOT NULL, -- 11-48 or 51-85
    condition_code VARCHAR(32) NOT NULL CHECK (condition_code IN (
        'HEALTHY','CARIES','FILLING','CROWN','BRIDGE','IMPLANT','ROOT_CANAL',
        'EXTRACTION','ORTHO','VENEER','SCALING_WHITENING','PERIODONTAL'
    )),
    surfaces VARCHAR(16), -- e.g. MODBL
    clinical_notes TEXT,
    recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE treatment_plans (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id),
    branch_id UUID NOT NULL REFERENCES branches(id),
    patient_id UUID NOT NULL REFERENCES patients(id),
    dentist_id UUID NOT NULL REFERENCES staff_profiles(id),
    plan_number VARCHAR(32) NOT NULL UNIQUE,
    status VARCHAR(24) NOT NULL DEFAULT 'PROPOSED' CHECK (status IN ('PROPOSED','APPROVED','IN_PROGRESS','COMPLETED','CANCELLED')),
    subtotal_aed NUMERIC(12,2) NOT NULL DEFAULT 0,
    discount_aed NUMERIC(12,2) NOT NULL DEFAULT 0,
    vat_aed NUMERIC(12,2) NOT NULL DEFAULT 0,
    total_aed NUMERIC(12,2) NOT NULL DEFAULT 0,
    patient_signed_at TIMESTAMPTZ,
    signature_hash TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE treatment_plan_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    treatment_plan_id UUID NOT NULL REFERENCES treatment_plans(id) ON DELETE CASCADE,
    phase_number SMALLINT NOT NULL DEFAULT 1,
    fdi_tooth_number SMALLINT,
    service_id UUID NOT NULL REFERENCES services_catalog(id),
    dentist_id UUID NOT NULL REFERENCES staff_profiles(id),
    unit_price_aed NUMERIC(12,2) NOT NULL,
    vat_rate NUMERIC(5,2) NOT NULL,
    status VARCHAR(24) NOT NULL DEFAULT 'PLANNED' CHECK (status IN ('PLANNED','SCHEDULED','DONE','CANCELLED')),
    completed_at TIMESTAMPTZ
);

-- ============================================================================
-- 5. SMART APPOINTMENTS & RECEPTION
-- ============================================================================
CREATE TABLE appointments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id),
    branch_id UUID NOT NULL REFERENCES branches(id),
    patient_id UUID NOT NULL REFERENCES patients(id),
    dentist_id UUID NOT NULL REFERENCES staff_profiles(id),
    service_id UUID REFERENCES services_catalog(id),
    start_time TIMESTAMPTZ NOT NULL,
    end_time TIMESTAMPTZ NOT NULL,
    status VARCHAR(24) NOT NULL DEFAULT 'SCHEDULED' CHECK (status IN (
        'WAITLIST','SCHEDULED','CONFIRMED','CHECKED_IN','IN_CHAIR','COMPLETED','CANCELLED','NO_SHOW'
    )),
    reminder_channels JSONB NOT NULL DEFAULT '["SMS","WHATSAPP"]'::jsonb,
    notes TEXT,
    created_by UUID NOT NULL REFERENCES users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (end_time > start_time)
);
CREATE INDEX idx_appt_dentist_time ON appointments (dentist_id, start_time, end_time) WHERE status NOT IN ('CANCELLED','NO_SHOW','WAITLIST');

-- ============================================================================
-- 6. DOUBLE-ENTRY ACCOUNTING & FINANCIAL ERP
-- ============================================================================
CREATE TABLE chart_of_accounts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id),
    code VARCHAR(24) NOT NULL,
    name_ar TEXT NOT NULL,
    name_en TEXT NOT NULL,
    account_type VARCHAR(16) NOT NULL CHECK (account_type IN ('ASSET','LIABILITY','EQUITY','REVENUE','EXPENSE')),
    sub_type VARCHAR(32) NOT NULL, -- CASH, BANK, AR_PATIENT, AR_INSURANCE, AP_SUPPLIER, VAT_OUTPUT, VAT_INPUT, etc.
    is_system_account BOOLEAN NOT NULL DEFAULT FALSE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    UNIQUE(organization_id, code)
);

CREATE TABLE fiscal_periods (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id),
    period_name VARCHAR(32) NOT NULL,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    is_closed BOOLEAN NOT NULL DEFAULT FALSE,
    closed_by UUID REFERENCES users(id),
    closed_at TIMESTAMPTZ
);

CREATE TABLE journal_entries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id),
    branch_id UUID NOT NULL REFERENCES branches(id),
    entry_number VARCHAR(32) NOT NULL UNIQUE,
    entry_date DATE NOT NULL,
    source_module VARCHAR(32) NOT NULL, -- INVOICE, PAYMENT, EXPENSE, LAB, PURCHASE, PAYROLL, CREDIT_NOTE
    source_id UUID NOT NULL,
    description TEXT NOT NULL,
    is_posted BOOLEAN NOT NULL DEFAULT TRUE,
    is_immutable BOOLEAN NOT NULL DEFAULT TRUE,
    created_by UUID NOT NULL REFERENCES users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE journal_entry_lines (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    journal_entry_id UUID NOT NULL REFERENCES journal_entries(id),
    account_id UUID NOT NULL REFERENCES chart_of_accounts(id),
    debit_aed NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (debit_aed >= 0),
    credit_aed NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (credit_aed >= 0),
    dentist_id UUID REFERENCES staff_profiles(id),
    patient_id UUID REFERENCES patients(id),
    CHECK ((debit_aed > 0 AND credit_aed = 0) OR (credit_aed > 0 AND debit_aed = 0))
);

-- ============================================================================
-- 7. INVOICING, UAE VAT ENGINE & UAE eINVOICING (PEPPOL / ASP)
-- ============================================================================
CREATE TABLE invoices (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id),
    branch_id UUID NOT NULL REFERENCES branches(id),
    invoice_number VARCHAR(32) NOT NULL UNIQUE,
    invoice_type VARCHAR(24) NOT NULL CHECK (invoice_type IN ('TAX_INVOICE','SIMPLIFIED_TAX','CREDIT_NOTE','DEBIT_NOTE','QUOTATION')),
    transaction_scope VARCHAR(8) NOT NULL CHECK (transaction_scope IN ('B2C','B2B','B2G')),
    patient_id UUID REFERENCES patients(id),
    insurer_id UUID,
    dentist_id UUID REFERENCES staff_profiles(id),
    issue_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    subtotal_aed NUMERIC(14,2) NOT NULL,
    discount_aed NUMERIC(14,2) NOT NULL DEFAULT 0,
    vat_total_aed NUMERIC(14,2) NOT NULL DEFAULT 0,
    grand_total_aed NUMERIC(14,2) NOT NULL,
    paid_aed NUMERIC(14,2) NOT NULL DEFAULT 0,
    status VARCHAR(24) NOT NULL DEFAULT 'ISSUED' CHECK (status IN ('DRAFT','ISSUED','PARTIALLY_PAID','PAID','CREDITED','VOIDED')),
    journal_entry_id UUID REFERENCES journal_entries(id),
    einvoice_uuid UUID,
    einvoice_status VARCHAR(24) NOT NULL DEFAULT 'NOT_APPLICABLE' CHECK (einvoice_status IN ('NOT_APPLICABLE','PENDING_ASP','SUBMITTED','ACCEPTED','REJECTED')),
    peppol_payload JSONB,
    is_finalized BOOLEAN NOT NULL DEFAULT TRUE,
    created_by UUID NOT NULL REFERENCES users(id)
);

CREATE TABLE payments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id),
    branch_id UUID NOT NULL REFERENCES branches(id),
    invoice_id UUID NOT NULL REFERENCES invoices(id),
    receipt_number VARCHAR(32) NOT NULL UNIQUE,
    payment_method VARCHAR(24) NOT NULL CHECK (payment_method IN ('CASH','CARD','BANK_TRANSFER','INSURANCE_SETTLEMENT','INSTALLMENT')),
    amount_aed NUMERIC(14,2) NOT NULL CHECK (amount_aed > 0),
    paid_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    journal_entry_id UUID REFERENCES journal_entries(id),
    received_by UUID NOT NULL REFERENCES users(id)
);

-- ============================================================================
-- 8. INSURANCE, TPAs & CLAIMS
-- ============================================================================
CREATE TABLE insurance_payers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id),
    name_ar TEXT NOT NULL,
    name_en TEXT NOT NULL,
    payer_type VARCHAR(16) NOT NULL CHECK (payer_type IN ('INSURER','TPA')),
    regulator_code VARCHAR(32), -- e.g. eClaimLink / Shafafiya payer code
    payment_terms_days SMALLINT NOT NULL DEFAULT 45
);

CREATE TABLE insurance_claims (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id),
    branch_id UUID NOT NULL REFERENCES branches(id),
    claim_number VARCHAR(48) NOT NULL UNIQUE,
    invoice_id UUID NOT NULL REFERENCES invoices(id),
    patient_id UUID NOT NULL REFERENCES patients(id),
    payer_id UUID NOT NULL REFERENCES insurance_payers(id),
    preauth_number VARCHAR(48),
    claimed_aed NUMERIC(14,2) NOT NULL,
    approved_aed NUMERIC(14,2) DEFAULT 0,
    status VARCHAR(24) NOT NULL DEFAULT 'SUBMITTED' CHECK (status IN ('PREAUTH_PENDING','SUBMITTED','APPROVED','PARTIALLY_APPROVED','REJECTED','RESUBMITTED','SETTLED')),
    rejection_reason TEXT,
    submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    settled_at TIMESTAMPTZ
);

-- ============================================================================
-- 9. INVENTORY, BATCHES, PURCHASING & DENTAL LABS
-- ============================================================================
CREATE TABLE inventory_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id),
    sku VARCHAR(48) NOT NULL,
    barcode VARCHAR(64),
    name_ar TEXT NOT NULL,
    name_en TEXT NOT NULL,
    category VARCHAR(32) NOT NULL, -- FILLING, IMPLANT, ORTHO, STERILIZATION, SURGICAL, OFFICE, EQUIPMENT
    purchase_price_aed NUMERIC(12,2) NOT NULL,
    reorder_level NUMERIC(10,2) NOT NULL DEFAULT 10,
    UNIQUE(organization_id, sku)
);

CREATE TABLE inventory_batches (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    item_id UUID NOT NULL REFERENCES inventory_items(id),
    branch_id UUID NOT NULL REFERENCES branches(id),
    batch_number VARCHAR(64) NOT NULL,
    expiry_date DATE NOT NULL,
    quantity_on_hand NUMERIC(12,2) NOT NULL DEFAULT 0,
    unit_cost_aed NUMERIC(12,2) NOT NULL
);

CREATE TABLE dental_lab_orders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id),
    branch_id UUID NOT NULL REFERENCES branches(id),
    case_number VARCHAR(32) NOT NULL UNIQUE,
    lab_name TEXT NOT NULL,
    patient_id UUID NOT NULL REFERENCES patients(id),
    dentist_id UUID NOT NULL REFERENCES staff_profiles(id),
    prosthesis_type VARCHAR(32) NOT NULL, -- CROWN, BRIDGE, VENEER, IMPLANT_ABUTMENT, DENTURE, ORTHO_APPLIANCE
    fdi_teeth VARCHAR(64),
    shade VARCHAR(16),
    sent_date DATE NOT NULL,
    due_date DATE NOT NULL,
    cost_aed NUMERIC(12,2) NOT NULL,
    status VARCHAR(24) NOT NULL DEFAULT 'SENT' CHECK (status IN ('SENT','IN_PRODUCTION','TRY_IN','REMAKE','DELIVERED','SEATED')),
    journal_entry_id UUID REFERENCES journal_entries(id)
);

-- ============================================================================
-- 10. IMMUTABLE AUDIT TRAIL, ALERTS, CCTV & GOV INTEGRATION QUEUE
-- ============================================================================
CREATE TABLE audit_logs (
    id BIGSERIAL PRIMARY KEY,
    organization_id UUID NOT NULL REFERENCES organizations(id),
    branch_id UUID REFERENCES branches(id),
    user_id UUID REFERENCES users(id),
    action VARCHAR(64) NOT NULL, -- VIEW_EMR, EDIT_PATIENT, ISSUE_INVOICE, VOID_INVOICE, DISCOUNT_OVERRIDE, REFUND, etc.
    entity_type VARCHAR(48) NOT NULL,
    entity_id TEXT NOT NULL,
    before_state JSONB,
    after_state JSONB,
    ip_address INET,
    session_device TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE cctv_access_logs (
    id BIGSERIAL PRIMARY KEY,
    organization_id UUID NOT NULL REFERENCES organizations(id),
    branch_id UUID NOT NULL REFERENCES branches(id),
    camera_zone VARCHAR(64) NOT NULL, -- RECEPTION, CORRIDOR, ENTRANCE, CASH_DESK (NEVER TREATMENT_ROOM)
    requested_by UUID NOT NULL REFERENCES users(id),
    legal_basis TEXT NOT NULL,
    approved_by UUID REFERENCES users(id),
    accessed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (camera_zone NOT IN ('TREATMENT_ROOM','CONSULTATION_ROOM','XRAY_ROOM'))
);

CREATE TABLE hie_integration_queue (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id),
    branch_id UUID NOT NULL REFERENCES branches(id),
    target_platform VARCHAR(24) NOT NULL CHECK (target_platform IN ('NABIDH','MALAFFI','RIAYATI','FTA_ASP','SHAFAAFIYA','ECLAIMLINK')),
    protocol VARCHAR(16) NOT NULL CHECK (protocol IN ('FHIR_R4','HL7_V2','PEPPOL_UBL','REST_JSON')),
    payload JSONB NOT NULL,
    status VARCHAR(24) NOT NULL DEFAULT 'STAGING_READY' CHECK (status IN ('STAGING_READY','QUEUED','TRANSMITTED','ACKNOWLEDGED','FAILED')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- 11. IMMUTABILITY PROTECTION TRIGGERS (UAE MEDICAL & FINANCIAL COMPLIANCE)
-- ============================================================================
CREATE OR REPLACE FUNCTION prevent_immutable_mutation() RETURNS TRIGGER AS $$
BEGIN
    RAISE EXCEPTION 'Compliance violation: % records cannot be modified or deleted. Use reversal/credit note or documented amendment.', TG_TABLE_NAME;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_audit_logs_immutable
BEFORE UPDATE OR DELETE ON audit_logs
FOR EACH ROW EXECUTE FUNCTION prevent_immutable_mutation();

CREATE TRIGGER trg_posted_journal_immutable
BEFORE UPDATE OR DELETE ON journal_entries
FOR EACH ROW WHEN (OLD.is_immutable = TRUE)
EXECUTE FUNCTION prevent_immutable_mutation();

CREATE TRIGGER trg_finalized_invoice_no_delete
BEFORE DELETE ON invoices
FOR EACH ROW WHEN (OLD.is_finalized = TRUE)
EXECUTE FUNCTION prevent_immutable_mutation();
