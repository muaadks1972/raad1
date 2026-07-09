"""End-to-end backend tests for Grade Report — Arabic RTL school system."""
import io
import json
import os
import sqlite3
import zipfile

import openpyxl
import pytest
import requests

BASE_URL = open("/app/frontend/.env").read().split("REACT_APP_BACKEND_URL=")[1].split("\n")[0].strip().rstrip("/")
API = f"{BASE_URL}/api"


# ---------------------------------------------------------------- AUTH
class TestAuth:
    def test_root(self):
        r = requests.get(f"{API}/")
        assert r.status_code == 200
        data = r.json()
        assert data.get("school") == "متوسطة كريمة أل البيت"
        assert data.get("developer") == "المهندس معاد كاظم"

    def test_login_wrong_credentials(self):
        r = requests.post(f"{API}/auth/login", json={"username": "Admin", "password": "WRONG"})
        assert r.status_code == 401

    def test_login_success_and_cookie(self):
        s = requests.Session()
        r = s.post(f"{API}/auth/login", json={"username": "Admin", "password": "Admin123"})
        assert r.status_code == 200
        data = r.json()
        assert "token" in data and isinstance(data["token"], str) and len(data["token"]) > 10
        assert data["user"]["username"] == "Admin"
        assert data["user"]["role"] == "admin"
        # cookie set
        assert "access_token" in s.cookies.get_dict()
        # /auth/me works with cookie
        r2 = s.get(f"{API}/auth/me")
        assert r2.status_code == 200
        assert r2.json()["username"] == "Admin"

    def test_me_with_bearer(self, admin_session):
        r = admin_session.get(f"{API}/auth/me")
        assert r.status_code == 200
        assert r.json()["role"] == "admin"

    def test_me_no_auth(self):
        r = requests.get(f"{API}/auth/me")
        assert r.status_code == 401


# ---------------------------------------------------------------- TEACHERS
class TestTeachers:
    def test_create_list_delete_teacher_and_login(self, admin_session):
        # create
        payload = {"username": "TEST_teacher1", "password": "pass1234", "full_name": "TEST Teacher One", "subject_ids": []}
        r = admin_session.post(f"{API}/teachers", json=payload)
        assert r.status_code == 200, r.text
        t = r.json()
        assert t["username"] == payload["username"]
        assert t["role"] == "teacher"
        assert "id" in t
        tid = t["id"]

        # list contains teacher
        r = admin_session.get(f"{API}/teachers")
        assert r.status_code == 200
        assert any(x["id"] == tid for x in r.json())

        # duplicate username -> 400
        r = admin_session.post(f"{API}/teachers", json=payload)
        assert r.status_code == 400

        # teacher can login
        s = requests.Session()
        r = s.post(f"{API}/auth/login", json={"username": "TEST_teacher1", "password": "pass1234"})
        assert r.status_code == 200
        assert r.json()["user"]["role"] == "teacher"

        # teacher can access /auth/me
        r = s.get(f"{API}/auth/me")
        assert r.status_code == 200

        # teacher cannot create another teacher (admin only)
        r = s.post(f"{API}/teachers", json={"username": "TEST_x", "password": "pass1234", "full_name": "x"})
        assert r.status_code == 403

        # patch teacher
        r = admin_session.patch(f"{API}/teachers/{tid}", json={"full_name": "Updated Name"})
        assert r.status_code == 200
        assert r.json()["full_name"] == "Updated Name"

        # delete
        r = admin_session.delete(f"{API}/teachers/{tid}")
        assert r.status_code == 200
        r = admin_session.get(f"{API}/teachers")
        assert not any(x["id"] == tid for x in r.json())


# ---------------------------------------------------------------- SUBJECTS
@pytest.fixture(scope="module")
def subject_id(admin_session):
    r = admin_session.post(f"{API}/subjects", json={"name": "TEST_رياضيات", "max_score": 100})
    assert r.status_code == 200, r.text
    sid = r.json()["id"]
    yield sid
    admin_session.delete(f"{API}/subjects/{sid}")


class TestSubjects:
    def test_crud_subject(self, admin_session):
        # create
        r = admin_session.post(f"{API}/subjects", json={"name": "TEST_علوم", "max_score": 100,
                                                        "color_thresholds": {"excellent": 90, "good": 75, "medium": 60, "weak": 50}})
        assert r.status_code == 200
        sid = r.json()["id"]
        assert r.json()["name"] == "TEST_علوم"

        # list
        r = admin_session.get(f"{API}/subjects")
        assert any(s["id"] == sid for s in r.json())

        # patch
        r = admin_session.patch(f"{API}/subjects/{sid}", json={"name": "TEST_علوم_محدّث", "max_score": 50})
        assert r.status_code == 200
        assert r.json()["name"] == "TEST_علوم_محدّث"
        assert r.json()["max_score"] == 50

        # delete
        r = admin_session.delete(f"{API}/subjects/{sid}")
        assert r.status_code == 200
        r = admin_session.get(f"{API}/subjects")
        assert not any(s["id"] == sid for s in r.json())


# ---------------------------------------------------------------- SECTIONS
@pytest.fixture(scope="module")
def section_id(admin_session):
    r = admin_session.post(f"{API}/sections", json={"name": "TEST_الأول متوسط - أ", "grade_level": "الأول", "teacher_ids": []})
    assert r.status_code == 200
    sid = r.json()["id"]
    yield sid
    admin_session.delete(f"{API}/sections/{sid}")


class TestSections:
    def test_section_crud(self, admin_session):
        r = admin_session.post(f"{API}/sections", json={"name": "TEST_شعبة-ب", "grade_level": "الثاني", "teacher_ids": []})
        assert r.status_code == 200
        sid = r.json()["id"]
        r = admin_session.patch(f"{API}/sections/{sid}", json={"name": "TEST_شعبة-ب-محدث", "teacher_ids": []})
        assert r.status_code == 200
        assert r.json()["name"] == "TEST_شعبة-ب-محدث"
        r = admin_session.delete(f"{API}/sections/{sid}")
        assert r.status_code == 200


# ---------------------------------------------------------------- STUDENTS
class TestStudents:
    def test_students_crud_filter_move(self, admin_session):
        # create sections A and B
        sa = admin_session.post(f"{API}/sections", json={"name": "TEST_secA", "teacher_ids": []}).json()["id"]
        sb = admin_session.post(f"{API}/sections", json={"name": "TEST_secB", "teacher_ids": []}).json()["id"]
        # add students in A
        s1 = admin_session.post(f"{API}/students", json={"full_name": "TEST_Ahmed", "section_id": sa}).json()
        s2 = admin_session.post(f"{API}/students", json={"full_name": "TEST_Bara", "section_id": sa}).json()
        assert "id" in s1
        # filter by section
        r = admin_session.get(f"{API}/students", params={"section_id": sa})
        assert r.status_code == 200
        ids = [s["id"] for s in r.json()]
        assert s1["id"] in ids and s2["id"] in ids
        r = admin_session.get(f"{API}/students", params={"section_id": sb})
        assert s1["id"] not in [s["id"] for s in r.json()]

        # move s1 to sb
        r = admin_session.patch(f"{API}/students/{s1['id']}", json={"section_id": sb})
        assert r.status_code == 200
        assert r.json()["section_id"] == sb
        r = admin_session.get(f"{API}/students", params={"section_id": sb})
        assert s1["id"] in [s["id"] for s in r.json()]

        # delete
        for sid in [s1["id"], s2["id"]]:
            admin_session.delete(f"{API}/students/{sid}")
        admin_session.delete(f"{API}/sections/{sa}")
        admin_session.delete(f"{API}/sections/{sb}")

    def test_import_excel(self, admin_session):
        sec_id = admin_session.post(f"{API}/sections", json={"name": "TEST_import_sec", "teacher_ids": []}).json()["id"]
        wb = openpyxl.Workbook()
        ws = wb.active
        ws.append(["الاسم"])  # header should be skipped
        ws.append(["TEST_Import_S1"])
        ws.append(["TEST_Import_S2"])
        ws.append(["TEST_Import_S3"])
        buf = io.BytesIO()
        wb.save(buf)
        buf.seek(0)
        files = {"file": ("students.xlsx", buf, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")}
        data = {"section_id": sec_id}
        r = admin_session.post(f"{API}/students/import-excel", files=files, data=data)
        assert r.status_code == 200, r.text
        assert r.json().get("imported") == 3
        r = admin_session.get(f"{API}/students", params={"section_id": sec_id})
        names = [s["full_name"] for s in r.json()]
        assert "TEST_Import_S1" in names and "TEST_Import_S3" in names
        # cleanup
        for st in r.json():
            admin_session.delete(f"{API}/students/{st['id']}")
        admin_session.delete(f"{API}/sections/{sec_id}")


# ---------------------------------------------------------------- GRADES
class TestGrades:
    def test_grade_flow(self, admin_session, subject_id, section_id):
        stu = admin_session.post(f"{API}/students", json={"full_name": "TEST_GradeStudent", "section_id": section_id}).json()
        # create grades of each type
        g_daily = admin_session.post(f"{API}/grades", json={
            "student_id": stu["id"], "subject_id": subject_id, "section_id": section_id,
            "grade_type": "daily", "score": 8, "exam_date": "2026-01-10"
        }).json()
        g_monthly = admin_session.post(f"{API}/grades", json={
            "student_id": stu["id"], "subject_id": subject_id, "section_id": section_id,
            "grade_type": "monthly", "score": 27, "exam_date": "2026-01-15"
        }).json()
        g_exam = admin_session.post(f"{API}/grades", json={
            "student_id": stu["id"], "subject_id": subject_id, "section_id": section_id,
            "grade_type": "exam", "score": 45, "exam_date": "2026-01-20"
        }).json()
        assert all("id" in g for g in [g_daily, g_monthly, g_exam])

        # invalid grade type
        r = admin_session.post(f"{API}/grades", json={
            "student_id": stu["id"], "subject_id": subject_id, "section_id": section_id,
            "grade_type": "quiz", "score": 5, "exam_date": "2026-01-10"
        })
        assert r.status_code == 400

        # filter by student
        r = admin_session.get(f"{API}/grades", params={"student_id": stu["id"]})
        assert r.status_code == 200
        assert len(r.json()) == 3

        # filter by section+subject
        r = admin_session.get(f"{API}/grades", params={"section_id": section_id, "subject_id": subject_id})
        assert r.status_code == 200
        ids = [g["id"] for g in r.json()]
        assert g_daily["id"] in ids

        # filter by date range
        r = admin_session.get(f"{API}/grades", params={"date_from": "2026-01-14", "date_to": "2026-01-21"})
        assert r.status_code == 200
        ids = [g["id"] for g in r.json()]
        assert g_monthly["id"] in ids and g_exam["id"] in ids and g_daily["id"] not in ids

        # patch grade
        r = admin_session.patch(f"{API}/grades/{g_daily['id']}", json={"score": 9.5})
        assert r.status_code == 200
        assert r.json()["score"] == 9.5

        # delete
        r = admin_session.delete(f"{API}/grades/{g_exam['id']}")
        assert r.status_code == 200
        r = admin_session.get(f"{API}/grades", params={"student_id": stu["id"]})
        assert g_exam["id"] not in [g["id"] for g in r.json()]

        # cascade: delete student removes grades
        admin_session.delete(f"{API}/students/{stu['id']}")
        r = admin_session.get(f"{API}/grades", params={"student_id": stu["id"]})
        assert r.json() == []


# ---------------------------------------------------------------- FORMULAS
class TestFormulas:
    def test_validate_and_upsert(self, admin_session, subject_id):
        # rejects __import__
        r = admin_session.post(f"{API}/formulas/validate", json={"formula": "__import__('os')"})
        assert r.status_code == 200
        assert r.json()["valid"] is False
        # invalid expression
        r = admin_session.post(f"{API}/formulas/validate", json={"formula": "daily +*"})
        assert r.json()["valid"] is False
        # empty
        r = admin_session.post(f"{API}/formulas/validate", json={"formula": ""})
        assert r.json()["valid"] is False
        # unknown var
        r = admin_session.post(f"{API}/formulas/validate", json={"formula": "foo+1"})
        assert r.json()["valid"] is False
        # valid
        r = admin_session.post(f"{API}/formulas/validate", json={"formula": "(daily*0.3+monthly*0.3+exam*0.4)"})
        assert r.status_code == 200
        assert r.json()["valid"] is True and r.json()["error"] is None

        # upsert requires admin/teacher; use admin as teacher_id (own id)
        me = admin_session.get(f"{API}/auth/me").json()
        r = admin_session.post(f"{API}/formulas", json={
            "teacher_id": me["id"], "subject_id": subject_id,
            "formula": "(daily*0.3+monthly*0.3+exam*0.4)", "max_score": 100
        })
        assert r.status_code == 200, r.text
        fid = r.json()["id"]

        # upsert same combo returns same id
        r2 = admin_session.post(f"{API}/formulas", json={
            "teacher_id": me["id"], "subject_id": subject_id,
            "formula": "(daily+monthly+exam)", "max_score": 100
        })
        assert r2.status_code == 200
        assert r2.json()["id"] == fid
        assert r2.json()["formula"] == "(daily+monthly+exam)"

        # reject invalid on save
        r = admin_session.post(f"{API}/formulas", json={
            "teacher_id": me["id"], "subject_id": subject_id,
            "formula": "__import__('os')", "max_score": 100
        })
        assert r.status_code == 400


# ---------------------------------------------------------------- EXAM QUESTIONS
class TestExamQuestions:
    def test_upload_list_download_delete(self, admin_session, subject_id):
        content = b"TEST exam questions PDF content"
        files = {"file": ("q.pdf", io.BytesIO(content), "application/pdf")}
        data = {"subject_id": subject_id, "title": "TEST_امتحان1"}
        r = admin_session.post(f"{API}/exam-questions", files=files, data=data)
        assert r.status_code == 200, r.text
        qid = r.json()["id"]
        assert r.json()["title"] == "TEST_امتحان1"
        assert r.json()["size"] == len(content)

        # list
        r = admin_session.get(f"{API}/exam-questions")
        assert r.status_code == 200
        assert any(q["id"] == qid for q in r.json())
        assert all("file_data" not in q for q in r.json())

        # download
        r = admin_session.get(f"{API}/exam-questions/{qid}/download")
        assert r.status_code == 200
        assert r.content == content

        # delete
        r = admin_session.delete(f"{API}/exam-questions/{qid}")
        assert r.status_code == 200
        r = admin_session.get(f"{API}/exam-questions/{qid}/download")
        assert r.status_code == 404


# ---------------------------------------------------------------- CUSTOM REPORT
class TestCustomReport:
    def test_custom_report_filters(self, admin_session, subject_id, section_id):
        stu = admin_session.post(f"{API}/students", json={"full_name": "TEST_RepStudent", "section_id": section_id}).json()
        g1 = admin_session.post(f"{API}/grades", json={
            "student_id": stu["id"], "subject_id": subject_id, "section_id": section_id,
            "grade_type": "daily", "score": 7, "exam_date": "2026-01-05"
        }).json()
        g2 = admin_session.post(f"{API}/grades", json={
            "student_id": stu["id"], "subject_id": subject_id, "section_id": section_id,
            "grade_type": "exam", "score": 40, "exam_date": "2026-01-25"
        }).json()

        r = admin_session.post(f"{API}/reports/custom", json={
            "section_ids": [section_id], "subject_ids": [subject_id],
            "grade_types": ["daily", "exam"], "columns": []
        })
        assert r.status_code == 200
        data = r.json()
        assert "grades" in data and "count" in data
        assert data["count"] >= 2

        # filter grade_types=daily
        r = admin_session.post(f"{API}/reports/custom", json={
            "section_ids": [section_id], "subject_ids": [subject_id],
            "grade_types": ["daily"], "columns": []
        })
        ids = [g["id"] for g in r.json()["grades"]]
        assert g1["id"] in ids and g2["id"] not in ids

        # date filter
        r = admin_session.post(f"{API}/reports/custom", json={
            "date_from": "2026-01-20", "date_to": "2026-01-30", "columns": []
        })
        ids = [g["id"] for g in r.json()["grades"]]
        assert g2["id"] in ids and g1["id"] not in ids

        # cleanup
        admin_session.delete(f"{API}/students/{stu['id']}")


# ---------------------------------------------------------------- BACKUP / RESTORE
class TestBackup:
    def test_backup_download(self, admin_session):
        r = admin_session.get(f"{API}/backup/create")
        assert r.status_code == 200
        assert "attachment" in r.headers.get("Content-Disposition", "")
        dump = json.loads(r.content.decode("utf-8"))
        assert "version" in dump and "data" in dump
        for c in ["users", "subjects", "sections", "students", "grades", "formulas", "exam_questions"]:
            assert c in dump["data"]

    def test_backup_restore_preserves_admin(self, admin_session):
        # snapshot before
        before = admin_session.get(f"{API}/backup/create").json()
        # create a marker teacher
        marker = admin_session.post(f"{API}/teachers", json={"username": "TEST_marker", "password": "pass1234", "full_name": "Marker"}).json()
        # build minimal restore dump - only subjects with a marker
        dump = {
            "version": 1,
            "data": {
                "subjects": [{"id": "test-restored-sub", "name": "TEST_restored_subject", "max_score": 100, "color_thresholds": {"excellent": 90}}],
                "users": []
            }
        }
        payload = json.dumps(dump).encode("utf-8")
        files = {"file": ("restore.json", io.BytesIO(payload), "application/json")}
        r = admin_session.post(f"{API}/backup/restore", files=files)
        assert r.status_code == 200, r.text
        # verify admin still exists (login still works)
        s = requests.Session()
        r = s.post(f"{API}/auth/login", json={"username": "Admin", "password": "Admin123"})
        assert r.status_code == 200
        # verify marker teacher was removed (non-admin users deleted)
        r = admin_session.get(f"{API}/teachers")
        assert not any(t["username"] == "TEST_marker" for t in r.json())
        # verify restored subject exists
        r = admin_session.get(f"{API}/subjects")
        assert any(s2["id"] == "test-restored-sub" for s2 in r.json())


# ---------------------------------------------------------------- EXPORTS
class TestExports:
    def test_export_sqlite(self, admin_session, tmp_path):
        r = admin_session.get(f"{API}/export/sqlite")
        assert r.status_code == 200
        assert r.headers.get("content-type") in ("application/x-sqlite3",)
        p = tmp_path / "export.sqlite"
        p.write_bytes(r.content)
        conn = sqlite3.connect(str(p))
        cur = conn.cursor()
        cur.execute("SELECT name FROM sqlite_master WHERE type='table'")
        tables = {row[0] for row in cur.fetchall()}
        for t in ["users", "subjects", "sections", "students", "grades", "formulas"]:
            assert t in tables
        # basic query
        cur.execute("SELECT COUNT(*) FROM users")
        assert cur.fetchone()[0] >= 1
        conn.close()

    def test_export_access_zip(self, admin_session):
        r = admin_session.get(f"{API}/export/access")
        assert r.status_code == 200
        assert r.headers.get("content-type") == "application/zip"
        zf = zipfile.ZipFile(io.BytesIO(r.content))
        names = zf.namelist()
        for t in ["users.csv", "subjects.csv", "sections.csv", "students.csv", "grades.csv", "formulas.csv"]:
            assert t in names


# ---------------------------------------------------------------- CHANGE PASSWORD
class TestChangePassword:
    def test_change_password_flow(self):
        # Create a temp teacher for this test to avoid disturbing admin
        admin = requests.Session()
        r = admin.post(f"{API}/auth/login", json={"username": "Admin", "password": "Admin123"})
        assert r.status_code == 200
        admin.headers.update({"Authorization": f"Bearer {r.json()['token']}"})

        # Create test teacher
        r = admin.post(f"{API}/teachers", json={"username": "TEST_pw_user", "password": "old_pass", "full_name": "PW Test"})
        assert r.status_code == 200
        tid = r.json()["id"]

        try:
            # login as teacher
            s = requests.Session()
            r = s.post(f"{API}/auth/login", json={"username": "TEST_pw_user", "password": "old_pass"})
            assert r.status_code == 200

            # wrong current password
            r = s.post(f"{API}/auth/change-password", json={"current_password": "WRONG", "new_password": "newer_pass"})
            assert r.status_code == 400

            # too short new password
            r = s.post(f"{API}/auth/change-password", json={"current_password": "old_pass", "new_password": "ab"})
            assert r.status_code == 400

            # change password + username
            r = s.post(f"{API}/auth/change-password", json={
                "current_password": "old_pass", "new_password": "new_pass_ok", "new_username": "TEST_pw_user_renamed"
            })
            assert r.status_code == 200, r.text

            # login with new credentials
            s2 = requests.Session()
            r = s2.post(f"{API}/auth/login", json={"username": "TEST_pw_user_renamed", "password": "new_pass_ok"})
            assert r.status_code == 200

            # old creds should fail
            s3 = requests.Session()
            r = s3.post(f"{API}/auth/login", json={"username": "TEST_pw_user", "password": "old_pass"})
            assert r.status_code == 401
        finally:
            admin.delete(f"{API}/teachers/{tid}")
