# دليل الحصول على ملف التثبيت الفعلي (.exe / .msi) لويندوز 11 بدون تثبيت أي أدوات

## الطريقة الأسهل (GitHub Actions — بدون تثبيت Rust أو Node.js على جهازك)

1. أنشئ مستودعاً خاصاً (**Private Repository**) على حسابك في [GitHub](https://github.com/new).
2. فك ضغط ملف `uae_dental_erp_package.zip` وارفع كامل محتويات المجلد (بما فيها مجلد `.github/workflows/`) إلى المستودع.
3. افتح تبويب **Actions** داخل المستودع في GitHub.
4. اختر سير العمل **`Build Standalone Native Windows 11 EXE`** ثم اضغط **Run workflow**.
5. بعد انتهاء البناء (حوالي 5 إلى 8 دقائق)، ستتحقق العملية تلقائياً من سلامة الملفات (SHA-256) وتُشغّل جميع الاختبارات (14/14)، ثم تظهر لك حزمة **`UAE-Dental-ERP-Windows11-Native-Installer`** في أسفل الصفحة.
6. حمّل الحزمة وستجد بداخلها ملف التثبيت المستقل **`.exe`** (NSIS) وملف **`.msi`** جاهزين للتثبيت مباشرةً على **Windows 11**.

## English Quick Steps (Zero Local Tooling)

1. Create a **Private Repository** on GitHub.
2. Unzip `uae_dental_erp_package.zip` and push/upload all files (including `.github/workflows/`).
3. Open **Actions** → select **`Build Standalone Native Windows 11 EXE`** → click **Run workflow**.
4. Wait ~5–8 minutes for integrity verification, 14/14 tests, and native Windows compilation.
5. Download the **`UAE-Dental-ERP-Windows11-Native-Installer`** artifact containing both **`.exe`** and **`.msi`** installers.

## التوقيع الرقمي (Optional Production Code Signing)
- For public distribution across clinics, sign the generated `.exe` / `.msi` using an **OV Code Signing** certificate or **Azure Artifact Signing**.
- Registered Developer: **Hamada gomaa - 0541920926**
