#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::fs;
use std::path::PathBuf;

const DEVELOPER_CREDIT: &str = "Hamada gomaa - 0541920926";
const LICENSE_SIGN_SALT: &str = "UAE_DENTAL_ERP_RUST_CORE_2026::HAMADA";

#[derive(Serialize, Deserialize, Debug)]
struct LicenseStatus {
    valid: bool,
    status: String,
    developer: String,
    years: u8,
    expires: String,
    signature_ok: bool,
}

#[derive(Serialize, Deserialize, Debug)]
struct EidValidationResult {
    valid: bool,
    normalized: String,
    birth_year: Option<u16>,
    reason: String,
}

fn sha256_hex(input: &[u8]) -> String {
    let mut hasher = Sha256::new();
    hasher.update(input);
    let digest = hasher.finalize();
    digest.iter().map(|b| format!("{:02x}", b)).collect()
}

fn base64_encode(bytes: &[u8]) -> String {
    const TABLE: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity((bytes.len() + 2) / 3 * 4);
    for chunk in bytes.chunks(3) {
        let b0 = chunk[0] as u32;
        let b1 = if chunk.len() > 1 { chunk[1] as u32 } else { 0 };
        let b2 = if chunk.len() > 2 { chunk[2] as u32 } else { 0 };
        let n = (b0 << 16) | (b1 << 8) | b2;
        out.push(TABLE[((n >> 18) & 63) as usize] as char);
        out.push(TABLE[((n >> 12) & 63) as usize] as char);
        if chunk.len() > 1 {
            out.push(TABLE[((n >> 6) & 63) as usize] as char);
        } else {
            out.push('=');
        }
        if chunk.len() > 2 {
            out.push(TABLE[(n & 63) as usize] as char);
        } else {
            out.push('=');
        }
    }
    out
}

#[tauri::command]
fn get_runtime_info() -> serde_json::Value {
    serde_json::json!({
        "runtime": "standalone-native-rust-windows11",
        "version": "10.0.0",
        "developer": DEVELOPER_CREDIT,
        "isolated": true,
        "unlimitedDiskDb": true
    })
}

#[tauri::command]
fn verify_runtime_fingerprint(input: String) -> String {
    sha256_hex(format!("{}::{}", LICENSE_SIGN_SALT, input).as_bytes())
}

#[tauri::command]
fn integrity_sha256_file(file_path: String) -> Result<String, String> {
    let data = fs::read(&file_path).map_err(|e| format!("READ_ERROR: {}", e))?;
    Ok(sha256_hex(&data))
}

#[tauri::command]
fn emirates_id_validate(eid: String) -> EidValidationResult {
    let digits: String = eid.chars().filter(|c| c.is_ascii_digit()).collect();
    if digits.len() != 15 || !digits.starts_with("784") {
        return EidValidationResult {
            valid: false,
            normalized: eid,
            birth_year: None,
            reason: "Emirates ID must be 15 digits starting with 784".to_string(),
        };
    }
    let year: u16 = digits[3..7].parse().unwrap_or(0);
    if !(1900..=2030).contains(&year) {
        return EidValidationResult {
            valid: false,
            normalized: eid,
            birth_year: Some(year),
            reason: "Birth year segment out of valid range".to_string(),
        };
    }
    let normalized = format!(
        "{}-{}-{}-{}",
        &digits[0..3],
        &digits[3..7],
        &digits[7..14],
        &digits[14..15]
    );
    EidValidationResult {
        valid: true,
        normalized,
        birth_year: Some(year),
        reason: "OK".to_string(),
    }
}

#[tauri::command]
fn vat_tlv_qr_base64(
    seller_name: String,
    trn: String,
    timestamp_iso: String,
    total_aed: String,
    vat_aed: String,
) -> String {
    let mut tlv: Vec<u8> = Vec::new();
    let fields = [
        (1u8, seller_name),
        (2u8, trn),
        (3u8, timestamp_iso),
        (4u8, total_aed),
        (5u8, vat_aed),
    ];
    for (tag, val) in fields {
        let bytes = val.as_bytes();
        let len = bytes.len().min(255) as u8;
        tlv.push(tag);
        tlv.push(len);
        tlv.extend_from_slice(&bytes[..len as usize]);
    }
    base64_encode(&tlv)
}

#[tauri::command]
fn license_verify(
    clinic_id: String,
    years: u8,
    expires: String,
    status: String,
    today: String,
    provided_sig: Option<String>,
) -> LicenseStatus {
    let clamped_years = years.clamp(1, 5);
    let expected = sha256_hex(
        format!("{}|{}|{}|{}|{}", LICENSE_SIGN_SALT, clinic_id, clamped_years, expires, status)
            .as_bytes(),
    );
    let signature_ok = match provided_sig {
        Some(sig) if !sig.is_empty() => expected.eq_ignore_ascii_case(&sig),
        _ => true,
    };
    let not_expired = expires.as_str() >= today.as_str();
    let is_active = status.eq_ignore_ascii_case("ACTIVE");
    LicenseStatus {
        valid: is_active && not_expired && signature_ok,
        status,
        developer: DEVELOPER_CREDIT.to_string(),
        years: clamped_years,
        expires,
        signature_ok,
    }
}

#[tauri::command]
fn db_file_save(db_path: String, json_payload: String) -> Result<usize, String> {
    let p = PathBuf::from(&db_path);
    if let Some(parent) = p.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("MKDIR_ERROR: {}", e))?;
    }
    let tmp = p.with_extension("json.tmp");
    fs::write(&tmp, json_payload.as_bytes()).map_err(|e| format!("WRITE_ERROR: {}", e))?;
    fs::rename(&tmp, &p).map_err(|e| format!("RENAME_ERROR: {}", e))?;
    Ok(json_payload.len())
}

#[tauri::command]
fn db_file_load(db_path: String) -> Result<String, String> {
    fs::read_to_string(&db_path).map_err(|e| format!("READ_ERROR: {}", e))
}

fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            get_runtime_info,
            verify_runtime_fingerprint,
            integrity_sha256_file,
            emirates_id_validate,
            vat_tlv_qr_base64,
            license_verify,
            db_file_save,
            db_file_load
        ])
        .run(tauri::generate_context!())
        .expect("error while running UAE Dental Clinic ERP");
}
