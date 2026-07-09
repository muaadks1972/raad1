# Grade Report — PRD (نظام تسجيل الدرجات وسجل المتابعة)

## Original Problem Statement
مشروع Grade Report — نظام تسجيل الدرجات وسجل المتابعة مخصص لمتوسطة كريمة أل البيت.
واجهة عربي RTL، وضع فاتح/داكن، Admin/Admin123. تطوير المهندس معاد كاظم.

## User Personas
- **مدير النظام (Admin)** — إدارة كاملة: مدرسون، مواد، شعب، طلبة، تقارير مخصصة، نسخ احتياطية.
- **المدرس (Teacher)** — تسجيل درجات، معادلاته الخاصة، رفع أسئلة، توليد تقارير.

## Architecture
- Backend: FastAPI + MongoDB (Motor), JWT auth (cookie + Bearer fallback), bcrypt hashing, simpleeval for formula safety.
- Frontend: React 19 + Tailwind + shadcn/ui, RTL Arabic, next-themes-style provider, jsPDF/docx.js for exports, xlsx for Excel.

## Core Requirements (Static)
1. RTL Arabic interface + light/dark modes.
2. Admin creates teacher accounts and links them to subjects.
3. Sections with linked teachers; Excel import for students.
4. Grade record with daily/monthly/exam types, dates, notes, teacher per subject.
5. Color-coded grades based on subject/formula thresholds.
6. Warnings for students without grades.
7. Exam questions upload/download per teacher.
8. Reports: section report + custom report builder.
9. Exports: PDF + DOCX + Print (with colored cells).
10. DB export: SQLite + Access (CSV ZIP).
11. Backup: JSON create/restore.
12. Per-teacher formula settings with safe evaluator + preview.
13. Edit saved grades in place (edit/delete).
14. Date range filter with live stats.
15. Change username/password from Profile.
16. User guide inside the app.
17. Developer credit: "تطوير المهندس معاد كاظم" in every layout and export.

## Implemented (2026-02)
- Auth: Login/Logout/Me/ChangePassword (JWT cookie + bearer).
- Admin seed on startup (Admin / Admin123).
- All entity CRUD: teachers, subjects, sections, students, grades, formulas, exam_questions.
- Excel import (`openpyxl`), section move, cascade grade delete.
- Formula: safe simpleeval on backend + safe recursive-descent parser on frontend. Rejects `__`, function calls, etc.
- Grades page: section+subject picker, live per-student avg + final with color pills, missing-grade warning, date range filter with banner + stats, saved-grades table with edit/delete.
- Formulas page: per teacher-subject formula + max_score + thresholds, live validation, preview.
- Custom Report Builder (10 selectable columns, filters by section/subject/type/teacher/date).
- Reports page: section report with optional subject scope, colored PDF/DOCX/print exports.
- Backup: JSON create + restore (preserves admin). SQLite + Access (CSV ZIP) exports.
- Guide page with accordion sections.
- RTL layout with sidebar on the right (verified visually).
- Testing agent: 19/19 backend tests + full frontend flow.

## Prioritized Backlog
### P1
- Migrate FastAPI startup/shutdown to lifespan handler.
- Add `DialogDescription` to Radix dialogs to silence a11y warnings.
- Partial PATCH models for subjects/sections (`SubjectUpdate`, `SectionUpdate`).
- Tighten CORS to explicit origin.

### P2
- SMS/email notifications for parents when grades drop below threshold.
- Bulk grade entry mode (Excel-like keyboard nav across the section table).
- Per-report signature line (المدير + المدرس) in exports.
- Two-factor auth for admin.

## Test Credentials
- Admin / Admin123 (see `/app/memory/test_credentials.md`).
