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
- Mobile PWA (manifest, SW, install prompt) + bottom navigation + QuickEntry swipe mode.
- School Settings (name, subtitle, primary color, logo letter, footer note) — dynamic branding across UI and exports.
- Yearly snapshots + internal teacher chat + exam-questions upload.
- Grade Level (الصف) on students, sections, custom-report filter.

## Iteration 5 (2026-02-XX) — 5 P0 items
- **Exam categories visible in Grades record**: chips on context card, per-category columns in summary table, dedicated "تصنيف الامتحان" column in saved-grades table.
- **Strict teacher-student linkage**: `/api/grades` and `/api/reports/custom` scope by `subject_ids ∩ section_ids` for teachers; POST `/api/grades` blocks non-owners with 403.
- **Multi-page PDF header repeat**: `exportPDF` rewritten to chunk rows (~18/page) and rebuild school header + subtitle + report title + table headers on every page. `printReport` uses `<thead>` with `display: table-header-group` for browser-native repetition.
- **Report layout revamp**: new detailed section on Reports page — اسم الطالب + المرحلة + الشعبة + المادة + تصنيف الامتحان + الدرجة + التاريخ. CustomReport gains a "category" column.
- **School Settings discoverability**: prominent primary button in sidebar bottom + gear icon in mobile top bar (both admin-only).
- Backend response for `/api/reports/custom` now includes `categories` list for enriched category-name rendering.
- Tests: 13/13 new pytest cases + 58/59 regression (one obsolete iteration2 assertion rewritten to match the new scoping rule).

## Iteration 8/9/10/11 (2026-02-XX) — Deployment prep + Landing page + REAL deploy fix
- **Iteration 11 (deploy blocker root cause):** `yarn build` was failing due to `docx@9.7.1` having a Babel/webpack incompatibility (`SyntaxError: arrow-super with class` in docx/dist/index.mjs). Downgraded to `docx@^8.6.0` — v8 API is 100% compatible with our usage (Document, Packer, Paragraph, Table, TableRow, TableCell, TextRun, HeadingLevel, AlignmentType, ShadingType, WidthType, BorderStyle, Header). Also removed unused `litellm @ https://customer-assets.emergentagent.com/...` (private URL Cloud Build can't reach) and `emergentintegrations==0.2.0` (requires private extra-index-url) from `requirements.txt`. Neither is imported anywhere in `/app/backend/`. Verified: `yarn build` now compiles successfully (466KB main + chunks); DOCX/PDF exports still produce valid files.
- **Deployment blocker fixed**: removed `.env`/`.env.*`/`*.env` patterns from `/app/.gitignore`.
- **External dependency removed**: Login page background switched from Unsplash CDN URL to a self-contained CSS radial gradient.
- **Live top clock** (`TopClock.jsx`): Arabic (ar-EG) time + full date, updates every second.
- **Landing page** at `/` (public): Hero + 10 features + 3 screenshots + CTA + WhatsApp (+9647711605595). Dashboard moved to `/dashboard`.
- Verified via `iteration_7.json` → `iteration_11.json` — 100% pass across all iterations.

## Prioritized Backlog
### P2
- Multi-tenant (independent DBs per school) — deferred.
- Daily automated Excel backup to a chosen path — needs cron/DevOps setup.
- Unified 1-click Excel bootstrap (single file, 4 sheets: teachers/subjects/sections/students).
- Split `server.py` (>1400 lines) into `routers/imports.py`, `routers/chat.py`, `routers/snapshots.py`, `routers/settings.py`.
- Migrate to FastAPI lifespan handler.
- Consider `jsPDF.autoTable` (text-based, faster, selectable text) as an alternative to html2canvas-based PDF for large reports (>200 students).
- SMS/email notifications for parents when grades drop below threshold.
- Bulk grade entry mode (Excel-like keyboard nav across the section table).
- Per-report signature line (المدير + المدرس) in exports.
- Two-factor auth for admin.

### Removed
- ~~P1 items (a11y warnings, partial PATCH models, CORS)~~ — completed in earlier iterations.

## Test Credentials
- Admin / Admin123 (see `/app/memory/test_credentials.md`).
