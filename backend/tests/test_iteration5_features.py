"""Iteration 5 tests — Grades categories, teacher-student isolation,
custom-report categories, student with grade_level+section, and PDF pagination
code-path checks (via file inspection)."""
import io
import os
import uuid
import requests
import pytest
import openpyxl

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL") or open("/app/frontend/.env").read().split("REACT_APP_BACKEND_URL=")[1].split("\n")[0].strip()
BASE_URL = BASE_URL.rstrip("/")
API = f"{BASE_URL}/api"
TAG = f"IT5_{uuid.uuid4().hex[:6]}"


@pytest.fixture(scope="module")
def admin():
    s = requests.Session()
    r = s.post(f"{API}/auth/login", json={"username": "Admin", "password": "Admin123"})
    assert r.status_code == 200, r.text
    s.headers.update({"Authorization": f"Bearer {r.json()['token']}"})
    return s


@pytest.fixture(scope="module")
def scenario(admin):
    """Create isolated resources:
    - 2 subjects (S_A, S_B)
    - 2 sections (Sec_A, Sec_B)
    - 1 teacher T_A owns S_A and is assigned to Sec_A only
    - Admin adds grades in all four combos to test isolation.
    """
    # subjects
    sa = admin.post(f"{API}/subjects", json={"name": f"{TAG}_SubA", "max_score": 100}).json()
    sb = admin.post(f"{API}/subjects", json={"name": f"{TAG}_SubB", "max_score": 100}).json()

    # teacher T_A with only Sub A
    t_username = f"{TAG}_teach_a"
    t_password = "TeachPass123"
    ta = admin.post(f"{API}/teachers", json={
        "username": t_username, "password": t_password,
        "full_name": f"{TAG}_Teacher_A", "subject_ids": [sa["id"]],
    }).json()

    # sections
    seca = admin.post(f"{API}/sections", json={
        "name": f"{TAG}_SecA", "grade_level": "الأول متوسط",
        "teacher_ids": [ta["id"]],  # T_A assigned to SecA only
    }).json()
    secb = admin.post(f"{API}/sections", json={
        "name": f"{TAG}_SecB", "grade_level": "الثاني متوسط",
        "teacher_ids": [],
    }).json()

    # students
    stu_a = admin.post(f"{API}/students", json={
        "full_name": f"{TAG}_Stu_A", "section_id": seca["id"],
        "grade_level": "الأول متوسط", "student_number": "101",
    }).json()
    stu_b = admin.post(f"{API}/students", json={
        "full_name": f"{TAG}_Stu_B", "section_id": secb["id"],
        "grade_level": "الثاني متوسط", "student_number": "202",
    }).json()

    # a grade category owned by teacher T_A in subject A
    cat = admin.post(f"{API}/grade-categories", json={
        "subject_id": sa["id"], "name": "شهري 1", "weight": 30, "teacher_id": ta["id"],
    }).json()

    # grades: stu_a in secA subA (T_A can see), stu_a in secA subB (T_A cannot see — wrong subject),
    #         stu_b in secB subA (T_A cannot see — wrong section), stu_b in secB subB (T_A cannot see)
    def _mk(stu, sub, sec, score, cat_id=None):
        return admin.post(f"{API}/grades", json={
            "student_id": stu["id"], "subject_id": sub["id"], "section_id": sec["id"],
            "grade_type": "category" if cat_id else "daily",
            "category_id": cat_id, "score": score, "exam_date": "2026-01-05",
        }).json()

    g_aa = _mk(stu_a, sa, seca, 90, cat["id"])
    g_ab = _mk(stu_a, sa, seca, 80)  # daily
    g_wrong_sub = _mk(stu_a, sb, seca, 70)  # T_A cannot see (wrong subject)
    g_wrong_sec = _mk(stu_b, sa, secb, 60)  # T_A cannot see (wrong section)
    g_bb = _mk(stu_b, sb, secb, 50)  # T_A cannot see

    # teacher session
    ts = requests.Session()
    r = ts.post(f"{API}/auth/login", json={"username": t_username, "password": t_password})
    assert r.status_code == 200, r.text
    ts.headers.update({"Authorization": f"Bearer {r.json()['token']}"})

    yield {
        "sa": sa, "sb": sb, "ta": ta, "seca": seca, "secb": secb,
        "stu_a": stu_a, "stu_b": stu_b, "cat": cat,
        "grades": {"g_aa": g_aa, "g_ab": g_ab, "g_wrong_sub": g_wrong_sub,
                   "g_wrong_sec": g_wrong_sec, "g_bb": g_bb},
        "teacher_session": ts,
    }

    # cleanup
    admin.delete(f"{API}/students/{stu_a['id']}")
    admin.delete(f"{API}/students/{stu_b['id']}")
    for g in [g_aa, g_ab, g_wrong_sub, g_wrong_sec, g_bb]:
        try:
            admin.delete(f"{API}/grades/{g.get('id','')}")
        except Exception:
            pass
    admin.delete(f"{API}/grade-categories/{cat['id']}")
    admin.delete(f"{API}/sections/{seca['id']}")
    admin.delete(f"{API}/sections/{secb['id']}")
    admin.delete(f"{API}/subjects/{sa['id']}")
    admin.delete(f"{API}/subjects/{sb['id']}")
    admin.delete(f"{API}/teachers/{ta['id']}")


# ---------- P0: Teacher-student linkage on /api/grades ----------
class TestGradesIsolation:
    def test_admin_sees_all(self, admin, scenario):
        r = admin.get(f"{API}/grades", params={"section_id": scenario["seca"]["id"]})
        assert r.status_code == 200
        rows = r.json()
        ids = {g["id"] for g in rows}
        # at least the two grades placed in secA
        assert scenario["grades"]["g_aa"]["id"] in ids
        assert scenario["grades"]["g_ab"]["id"] in ids

    def test_teacher_sees_only_allowed_no_filter(self, scenario):
        ts = scenario["teacher_session"]
        r = ts.get(f"{API}/grades")
        assert r.status_code == 200
        rows = r.json()
        # every grade must be sub A + sec A
        for g in rows:
            assert g["subject_id"] == scenario["sa"]["id"]
            assert g["section_id"] == scenario["seca"]["id"]
        ids = {g["id"] for g in rows}
        assert scenario["grades"]["g_aa"]["id"] in ids
        assert scenario["grades"]["g_ab"]["id"] in ids
        assert scenario["grades"]["g_wrong_sub"]["id"] not in ids
        assert scenario["grades"]["g_wrong_sec"]["id"] not in ids
        assert scenario["grades"]["g_bb"]["id"] not in ids

    def test_teacher_explicit_wrong_subject_filter_returns_empty(self, scenario):
        ts = scenario["teacher_session"]
        # Ask explicitly for Sub B — teacher does NOT teach it
        r = ts.get(f"{API}/grades", params={"subject_id": scenario["sb"]["id"]})
        assert r.status_code == 200
        assert r.json() == []

    def test_teacher_explicit_wrong_section_filter_returns_empty(self, scenario):
        ts = scenario["teacher_session"]
        r = ts.get(f"{API}/grades", params={"section_id": scenario["secb"]["id"]})
        assert r.status_code == 200
        assert r.json() == []


# ---------- P0: Teacher cannot create grade for foreign subject ----------
class TestGradeCreateIsolation:
    def test_teacher_create_grade_foreign_subject_403(self, scenario):
        ts = scenario["teacher_session"]
        r = ts.post(f"{API}/grades", json={
            "student_id": scenario["stu_a"]["id"],
            "subject_id": scenario["sb"]["id"],
            "section_id": scenario["seca"]["id"],
            "grade_type": "daily", "score": 10, "exam_date": "2026-01-06",
        })
        assert r.status_code == 403
        assert "لست مدرس هذه المادة" in r.json().get("detail", "")

    def test_teacher_create_grade_own_subject_ok(self, scenario):
        ts = scenario["teacher_session"]
        r = ts.post(f"{API}/grades", json={
            "student_id": scenario["stu_a"]["id"],
            "subject_id": scenario["sa"]["id"],
            "section_id": scenario["seca"]["id"],
            "grade_type": "daily", "score": 15, "exam_date": "2026-01-06",
        })
        assert r.status_code == 200
        # cleanup this one immediately
        gid = r.json()["id"]
        ts.delete(f"{API}/grades/{gid}")


# ---------- P0: /reports/custom teacher isolation + categories in response ----------
class TestCustomReport:
    def test_custom_report_returns_categories_admin(self, admin, scenario):
        r = admin.post(f"{API}/reports/custom", json={
            "section_ids": [scenario["seca"]["id"]],
            "subject_ids": [scenario["sa"]["id"]],
            "grade_types": [], "teacher_ids": [], "columns": [],
        })
        assert r.status_code == 200
        data = r.json()
        assert "grades" in data
        assert "categories" in data
        # categorized grade uses our cat — must be present in categories list
        cat_ids = {c["id"] for c in data["categories"]}
        assert scenario["cat"]["id"] in cat_ids

    def test_custom_report_teacher_isolation(self, scenario):
        ts = scenario["teacher_session"]
        # request all — server must scope to teacher's allowed sub/sec
        r = ts.post(f"{API}/reports/custom", json={})
        assert r.status_code == 200
        data = r.json()
        for g in data["grades"]:
            assert g["subject_id"] == scenario["sa"]["id"]
            assert g["section_id"] == scenario["seca"]["id"]

    def test_custom_report_teacher_requesting_foreign_returns_empty(self, scenario):
        ts = scenario["teacher_session"]
        r = ts.post(f"{API}/reports/custom", json={
            "section_ids": [scenario["secb"]["id"]],
            "subject_ids": [scenario["sb"]["id"]],
        })
        assert r.status_code == 200
        assert r.json()["grades"] == []


# ---------- P0: Student create + Excel import with grade_level ----------
class TestStudentGradeLevel:
    def test_create_student_with_grade_level_and_section(self, admin, scenario):
        payload = {
            "full_name": f"{TAG}_new_stu",
            "grade_level": "الثالث متوسط",
            "section_id": scenario["seca"]["id"],
            "student_number": "999",
        }
        r = admin.post(f"{API}/students", json=payload)
        assert r.status_code == 200
        created = r.json()
        assert created["grade_level"] == "الثالث متوسط"
        assert created["section_id"] == scenario["seca"]["id"]
        # verify persistence via list
        r2 = admin.get(f"{API}/students", params={"section_id": scenario["seca"]["id"]})
        assert r2.status_code == 200
        stu = next((s for s in r2.json() if s["id"] == created["id"]), None)
        assert stu is not None
        assert stu["grade_level"] == "الثالث متوسط"
        # cleanup
        admin.delete(f"{API}/students/{created['id']}")

    def test_excel_import_sets_grade_level_from_col_c(self, admin, scenario):
        # Build a small in-memory workbook: A=name, B=number, C=grade_level
        wb = openpyxl.Workbook()
        ws = wb.active
        ws.append(["اسم الطالب", "الرقم", "المرحلة"])  # header row (skipped)
        ws.append([f"{TAG}_excel_stu_1", "500", "الأول متوسط"])
        ws.append([f"{TAG}_excel_stu_2", "501", "الثاني متوسط"])
        buf = io.BytesIO()
        wb.save(buf)
        buf.seek(0)
        r = admin.post(
            f"{API}/students/import-excel",
            files={"file": ("students.xlsx", buf, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")},
            data={"section_id": scenario["seca"]["id"]},
        )
        assert r.status_code == 200, r.text
        assert r.json()["imported"] == 2
        # Verify created students have grade_level set
        listing = admin.get(f"{API}/students", params={"section_id": scenario["seca"]["id"]}).json()
        created = [s for s in listing if s["full_name"].startswith(f"{TAG}_excel_stu_")]
        assert len(created) == 2
        levels = {s["grade_level"] for s in created}
        assert levels == {"الأول متوسط", "الثاني متوسط"}
        for s in created:
            admin.delete(f"{API}/students/{s['id']}")


# ---------- Frontend code-path checks (no browser — file inspection) ----------
class TestExportHelpersPath:
    def test_export_pdf_paginates_and_rebuilds_header(self):
        with open("/app/frontend/src/lib/exportHelpers.js", "r", encoding="utf-8") as f:
            src = f.read()
        # rowsPerPage default present
        assert "rowsPerPage = opts.rowsPerPage || 18" in src
        # per-page HTML rebuild (calls buildPageHTML in a loop)
        assert "buildPageHTML(" in src
        # buildPageHTML rebuilds the school header + column headers each call
        assert "<thead>" in src and "headers.map" in src

    def test_print_report_thead_repeat_css(self):
        with open("/app/frontend/src/lib/exportHelpers.js", "r", encoding="utf-8") as f:
            src = f.read()
        assert "display: table-header-group" in src
