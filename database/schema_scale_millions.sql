-- ============================================================================
-- UAE Dental Clinic Management & ERP System v4.0 — Multi-Million Scale Schema
-- Registered & Developed by: Hamada Gomaa
-- Target Engine: PostgreSQL 16+ (Declarative Range Partitioning + BRIN + GIN)
-- Designed for 5,000,000+ EMR Cases & 20,000,000+ Appointments
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- 1. Protected Super Admin & User Memberships (RBAC + License Seat Binding)
CREATE TABLE IF NOT EXISTS user_memberships (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    username VARCHAR(80) UNIQUE NOT NULL,
    email VARCHAR(160) UNIQUE NOT NULL,
    full_name_ar VARCHAR(160) NOT NULL,
    full_name_en VARCHAR(160) NOT NULL,
    password_hash TEXT NOT NULL,
    role_code VARCHAR(40) NOT NULL,
    branch_id VARCHAR(32) NOT NULL DEFAULT 'ALL',
    is_protected_root BOOLEAN NOT NULL DEFAULT FALSE,
    license_seat_no INTEGER,
    membership_expiry DATE NOT NULL,
    permissions_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','SUSPENDED','LOCKED')),
    mfa_enabled BOOLEAN NOT NULL DEFAULT FALSE,
    last_login_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE OR REPLACE FUNCTION prevent_protected_root_tamper() RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP = 'DELETE' AND OLD.is_protected_root THEN
        RAISE EXCEPTION 'Protected Super Admin account cannot be deleted.';
    END IF;
    IF TG_OP = 'UPDATE' AND OLD.is_protected_root AND (NEW.is_protected_root = FALSE OR NEW.status <> 'ACTIVE') THEN
        RAISE EXCEPTION 'Protected Super Admin privileges cannot be downgraded or suspended.';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_protect_root_admin ON user_memberships;
CREATE TRIGGER trg_protect_root_admin
BEFORE UPDATE OR DELETE ON user_memberships
FOR EACH ROW EXECUTE FUNCTION prevent_protected_root_tamper();

-- 2. System Architecture Configuration (Controlled Exclusively by Protected Super Admin)
CREATE TABLE IF NOT EXISTS system_architecture_config (
    config_key VARCHAR(80) PRIMARY KEY,
    config_value JSONB NOT NULL,
    updated_by UUID REFERENCES user_memberships(id),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Database Backup & Restore Ledger
CREATE TABLE IF NOT EXISTS db_backup_snapshots (
    snapshot_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    label VARCHAR(160) NOT NULL,
    sha256_checksum VARCHAR(64) NOT NULL,
    record_counts JSONB NOT NULL,
    size_bytes BIGINT NOT NULL,
    created_by UUID REFERENCES user_memberships(id),
    restored_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Partitioned Appointments Table (Optimized for 20,000,000+ rows)
CREATE TABLE IF NOT EXISTS appointments_partitioned (
    appointment_id BIGINT GENERATED ALWAYS AS IDENTITY,
    branch_id VARCHAR(32) NOT NULL,
    department_id VARCHAR(32) NOT NULL,
    dentist_id VARCHAR(32) NOT NULL,
    patient_id BIGINT NOT NULL,
    service_id VARCHAR(32) NOT NULL,
    appointment_date DATE NOT NULL,
    start_minute SMALLINT NOT NULL,
    duration_minutes SMALLINT NOT NULL DEFAULT 30,
    status VARCHAR(24) NOT NULL DEFAULT 'CONFIRMED',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (appointment_date, appointment_id)
) PARTITION BY RANGE (appointment_date);

CREATE TABLE IF NOT EXISTS appointments_2026 PARTITION OF appointments_partitioned
    FOR VALUES FROM ('2026-01-01') TO ('2027-01-01');
CREATE TABLE IF NOT EXISTS appointments_2027 PARTITION OF appointments_partitioned
    FOR VALUES FROM ('2027-01-01') TO ('2028-01-01');
CREATE TABLE IF NOT EXISTS appointments_2028 PARTITION OF appointments_partitioned
    FOR VALUES FROM ('2028-01-01') TO ('2029-01-01');
CREATE TABLE IF NOT EXISTS appointments_default PARTITION OF appointments_partitioned DEFAULT;

-- O(log N) conflict check & keyset pagination indexes
CREATE INDEX IF NOT EXISTS idx_appt_part_slot_lookup
    ON appointments_partitioned (branch_id, dentist_id, appointment_date, start_minute);
CREATE INDEX IF NOT EXISTS idx_appt_part_date_brin
    ON appointments_partitioned USING BRIN (appointment_date);

-- 5. Partitioned EMR Cases Table (Optimized for 5,000,000+ clinical cases)
CREATE TABLE IF NOT EXISTS emr_cases_partitioned (
    case_id BIGINT GENERATED ALWAYS AS IDENTITY,
    mrn VARCHAR(40) NOT NULL,
    emirates_id VARCHAR(32),
    patient_name_ar VARCHAR(180) NOT NULL,
    patient_name_en VARCHAR(180) NOT NULL,
    branch_id VARCHAR(32) NOT NULL,
    dentist_id VARCHAR(32) NOT NULL,
    cdt_code VARCHAR(16),
    diagnosis_summary TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (created_at, case_id)
) PARTITION BY RANGE (created_at);

CREATE TABLE IF NOT EXISTS emr_cases_2026 PARTITION OF emr_cases_partitioned
    FOR VALUES FROM ('2026-01-01 00:00:00+00') TO ('2027-01-01 00:00:00+00');
CREATE TABLE IF NOT EXISTS emr_cases_2027 PARTITION OF emr_cases_partitioned
    FOR VALUES FROM ('2027-01-01 00:00:00+00') TO ('2028-01-01 00:00:00+00');
CREATE TABLE IF NOT EXISTS emr_cases_default PARTITION OF emr_cases_partitioned DEFAULT;

CREATE INDEX IF NOT EXISTS idx_emr_part_mrn ON emr_cases_partitioned (mrn);
CREATE INDEX IF NOT EXISTS idx_emr_part_eid ON emr_cases_partitioned (emirates_id);
CREATE INDEX IF NOT EXISTS idx_emr_part_name_trgm ON emr_cases_partitioned USING GIN (patient_name_en gin_trgm_ops);
