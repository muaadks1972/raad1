"""Iteration 4 backend tests: settings, snapshots, bulk imports, chat, and student grade_level."""
import io
import os
import uuid

import openpyxl
import pytest
import requests


BASE_URL = open("/app/frontend/.env").read().split("REACT_APP_BACKEND_URL=")[1].split("\n")[0].strip().rstrip("/")
API = f"{BASE_URL}/api"


def _xlsx(rows):
    wb = openpyxl.Workbook()
    ws = wb.active
    for r in rows:
        ws.append(r)
    buf = io.BytesIO()
    wb.save(buf)
    buf.seek(0)
    return buf


# ------------------------------------------------------------- SETTINGS
class TestSettings:
    def test_get_settings_defaults(self, admin_session):
        r = admin_session.get(f"{API}/settings")
        assert r.status_code == 200
        data = r.json()
        for k in ("school_name", "subtitle", "primary_color", "logo_letter", "footer_note"):
            assert k in data
            assert data[k]  # non-empty default

    def test_put_settings_admin_updates(self, admin_session):
        new_color = "#" + uuid.uuid4().hex[:6]
        payload = {
            "school_name": "TEST_مدرسة كريمة",
            "subtitle": "TEST_subtitle",
            "primary_color": new_color,
            "logo_letter": "T",
            "footer_note": "TEST_footer",
        }
        r = admin_session.put(f"{API}/settings", json=payload)
        assert r.status_code == 200, r.text
        data = r.json()
        assert data["school_name"] == "TEST_مدرسة كريمة"
        assert data["primary_color"].lower() == new_color.lower()

        # verify persisted via GET
        r2 = admin_session.get(f"{API}/settings")
        assert r2.json()["school_name"] == "TEST_مدرسة كريمة"

        # restore to defaults for cleanliness
        admin_session.put(f"{API}/settings", json={
            "school_name": "متوسطة كريمة أل البيت",
            "subtitle": "سجل الدرجات والمتابعة",
            "primary_color": "#35704E",
            "logo_letter": "ك",
            "footer_note": "تطوير المهندس معاد كاظم",
        })

    def test_put_settings_teacher_forbidden(self, admin_session):
        # create a temp teacher
        u = f"TEST_settings_t_{uuid.uuid4().hex[:6]}"
        admin_session.post(f"{API}/teachers", json={"username": u, "password": "pass1234", "full_name": "T Settings"})
        try:
            s = requests.Session()
            r = s.post(f"{API}/auth/login", json={"username": u, "password": "pass1234"})
            assert r.status_code == 200
            s.headers["Authorization"] = f"Bearer {r.json()['token']}"
            r = s.put(f"{API}/settings", json={"school_name": "hack"})
            assert r.status_code == 403
        finally:
            teachers = admin_session.get(f"{API}/teachers").json()
            for t in teachers:
                if t["username"] == u:
                    admin_session.delete(f"{API}/teachers/{t['id']}")


# ------------------------------------------------------------- SNAPSHOTS
class TestSnapshots:
    def test_snapshot_create_list_get_delete(self, admin_session):
        name = f"TEST_snap_{uuid.uuid4().hex[:6]}"
        r = admin_session.post(f"{API}/snapshots", json={"name": name})
        assert r.status_code == 200, r.text
        snap = r.json()
        assert snap["name"] == name
        assert "counts" in snap
        for c in ("users", "subjects", "sections", "students", "grades"):
            assert c in snap["counts"]
        sid = snap["id"]

        # list should include but WITHOUT `data`
        r = admin_session.get(f"{API}/snapshots")
        assert r.status_code == 200
        found = [x for x in r.json() if x["id"] == sid]
        assert len(found) == 1
        assert "data" not in found[0]

        # get full
        r = admin_session.get(f"{API}/snapshots/{sid}")
        assert r.status_code == 200
        assert "data" in r.json()
        assert "users" in r.json()["data"]

        # delete
        r = admin_session.delete(f"{API}/snapshots/{sid}")
        assert r.status_code == 200
        r = admin_session.get(f"{API}/snapshots/{sid}")
        assert r.status_code == 404

    def test_reset_year_preserves_structure(self, admin_session):
        # Create structural + student data first
        subj = admin_session.post(f"{API}/subjects", json={"name": "TEST_rst_subj", "max_score": 100}).json()
        sec = admin_session.post(f"{API}/sections", json={"name": "TEST_rst_sec", "teacher_ids": []}).json()
        stu = admin_session.post(f"{API}/students", json={"full_name": "TEST_rst_stu", "section_id": sec["id"]}).json()
        u = f"TEST_rst_t_{uuid.uuid4().hex[:6]}"
        t = admin_session.post(f"{API}/teachers", json={"username": u, "password": "pass1234", "full_name": "Reset T"}).json()

        # snapshot before reset (safety net so we can restore if it went wrong — but not restoring here)
        snap = admin_session.post(f"{API}/snapshots", json={"name": f"TEST_pre_reset_{uuid.uuid4().hex[:6]}"}).json()

        # settings should also be preserved — put a marker
        admin_session.put(f"{API}/settings", json={"school_name": "TEST_MARKER_KEEP"})

        try:
            r = admin_session.post(f"{API}/snapshots/reset-year")
            assert r.status_code == 200

            # Students should be cleared
            students = admin_session.get(f"{API}/students").json()
            assert not any(s["id"] == stu["id"] for s in students)

            # Subject preserved
            subjects = admin_session.get(f"{API}/subjects").json()
            assert any(s["id"] == subj["id"] for s in subjects)

            # Section preserved
            sections = admin_session.get(f"{API}/sections").json()
            assert any(s["id"] == sec["id"] for s in sections)

            # Teacher preserved
            teachers = admin_session.get(f"{API}/teachers").json()
            assert any(x["id"] == t["id"] for x in teachers)

            # Settings preserved
            settings_after = admin_session.get(f"{API}/settings").json()
            assert settings_after["school_name"] == "TEST_MARKER_KEEP"
        finally:
            # cleanup
            admin_session.delete(f"{API}/subjects/{subj['id']}")
            admin_session.delete(f"{API}/sections/{sec['id']}")
            admin_session.delete(f"{API}/teachers/{t['id']}")
            admin_session.delete(f"{API}/snapshots/{snap['id']}")
            # restore default settings
            admin_session.put(f"{API}/settings", json={
                "school_name": "متوسطة كريمة أل البيت",
                "subtitle": "سجل الدرجات والمتابعة",
                "primary_color": "#35704E",
                "logo_letter": "ك",
                "footer_note": "تطوير المهندس معاد كاظم",
            })


# ------------------------------------------------------------- BULK IMPORT
class TestBulkImport:
    def test_import_subjects(self, admin_session):
        buf = _xlsx([
            ["الاسم", "الدرجة"],  # header row
            ["TEST_imp_subj_A", 100],
            ["TEST_imp_subj_B", 50],
            ["TEST_imp_subj_C", ""],
        ])
        files = {"file": ("s.xlsx", buf, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")}
        r = admin_session.post(f"{API}/import/subjects", files=files)
        assert r.status_code == 200, r.text
        assert r.json()["imported"] == 3
        subs = admin_session.get(f"{API}/subjects").json()
        names = {s["name"]: s for s in subs}
        assert "TEST_imp_subj_A" in names
        assert names["TEST_imp_subj_A"]["max_score"] == 100
        assert names["TEST_imp_subj_B"]["max_score"] == 50
        assert names["TEST_imp_subj_C"]["max_score"] == 100  # default
        for n in ("TEST_imp_subj_A", "TEST_imp_subj_B", "TEST_imp_subj_C"):
            admin_session.delete(f"{API}/subjects/{names[n]['id']}")

    def test_import_sections(self, admin_session):
        buf = _xlsx([
            ["الاسم", "المرحلة"],
            ["TEST_imp_sec_A", "الأول متوسط"],
            ["TEST_imp_sec_B", "الثاني"],
        ])
        files = {"file": ("s.xlsx", buf, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")}
        r = admin_session.post(f"{API}/import/sections", files=files)
        assert r.status_code == 200, r.text
        assert r.json()["imported"] == 2
        secs = admin_session.get(f"{API}/sections").json()
        d = {s["name"]: s for s in secs}
        assert "TEST_imp_sec_A" in d
        assert d["TEST_imp_sec_A"].get("grade_level") == "الأول متوسط"
        assert d["TEST_imp_sec_B"].get("grade_level") == "الثاني"
        for n in ("TEST_imp_sec_A", "TEST_imp_sec_B"):
            admin_session.delete(f"{API}/sections/{d[n]['id']}")

    def test_import_teachers(self, admin_session):
        # Prep: one subject
        subj = admin_session.post(f"{API}/subjects", json={"name": "TEST_imp_teach_subj", "max_score": 100}).json()
        u1 = f"TEST_imp_t_{uuid.uuid4().hex[:6]}"
        u2 = f"TEST_imp_t_{uuid.uuid4().hex[:6]}"
        # Row 1: existing username (Admin)  -> skip
        # Row 2 & 3: fresh teachers
        buf = _xlsx([
            ["الاسم", "المستخدم", "كلمة السر", "المواد"],
            ["TEST T1", u1, "pass1234", "TEST_imp_teach_subj"],
            ["TEST T2", u2, "pass1234", "TEST_imp_teach_subj|NON_EXIST"],
            ["ADMIN CLONE", "Admin", "pw", ""],  # should be skipped
        ])
        files = {"file": ("t.xlsx", buf, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")}
        r = admin_session.post(f"{API}/import/teachers", files=files)
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["imported"] == 2
        assert body["skipped"] >= 1

        # verify login for new teacher and subject linking
        s = requests.Session()
        r = s.post(f"{API}/auth/login", json={"username": u1, "password": "pass1234"})
        assert r.status_code == 200
        tid1 = r.json()["user"]["id"]
        assert subj["id"] in r.json()["user"].get("subject_ids", [])

        # cleanup
        for t in admin_session.get(f"{API}/teachers").json():
            if t["username"] in (u1, u2):
                admin_session.delete(f"{API}/teachers/{t['id']}")
        admin_session.delete(f"{API}/subjects/{subj['id']}")

    def test_students_import_with_grade_level_and_section_col(self, admin_session):
        secA = admin_session.post(f"{API}/sections", json={"name": "TEST_stu_imp_A", "teacher_ids": []}).json()
        secB = admin_session.post(f"{API}/sections", json={"name": "TEST_stu_imp_B", "teacher_ids": []}).json()

        buf = _xlsx([
            ["الاسم", "الرقم", "المرحلة", "الشعبة"],  # header
            ["TEST_stu_grade_1", "1001", "الأول", ""],           # -> secA via form param fallback
            ["TEST_stu_grade_2", "1002", "الثاني", "TEST_stu_imp_B"],  # col D overrides -> secB
        ])
        files = {"file": ("st.xlsx", buf, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")}
        data = {"section_id": secA["id"]}
        r = admin_session.post(f"{API}/students/import-excel", files=files, data=data)
        assert r.status_code == 200, r.text
        assert r.json()["imported"] == 2

        stuA = admin_session.get(f"{API}/students", params={"section_id": secA["id"]}).json()
        stuB = admin_session.get(f"{API}/students", params={"section_id": secB["id"]}).json()
        name_to_row = {s["full_name"]: s for s in (stuA + stuB)}
        assert name_to_row["TEST_stu_grade_1"]["section_id"] == secA["id"]
        assert name_to_row["TEST_stu_grade_1"]["grade_level"] == "الأول"
        assert name_to_row["TEST_stu_grade_2"]["section_id"] == secB["id"]
        assert name_to_row["TEST_stu_grade_2"]["grade_level"] == "الثاني"

        # cleanup
        for s in stuA + stuB:
            admin_session.delete(f"{API}/students/{s['id']}")
        admin_session.delete(f"{API}/sections/{secA['id']}")
        admin_session.delete(f"{API}/sections/{secB['id']}")


# ------------------------------------------------------------- STUDENTS grade_level via API
class TestStudentGradeLevel:
    def test_create_and_patch_grade_level(self, admin_session):
        sec = admin_session.post(f"{API}/sections", json={"name": "TEST_gl_sec", "teacher_ids": []}).json()
        stu = admin_session.post(f"{API}/students", json={
            "full_name": "TEST_gl_stu", "section_id": sec["id"], "grade_level": "الأول متوسط"
        }).json()
        assert stu["grade_level"] == "الأول متوسط"
        # PATCH
        r = admin_session.patch(f"{API}/students/{stu['id']}", json={"grade_level": "الثاني متوسط"})
        assert r.status_code == 200
        assert r.json()["grade_level"] == "الثاني متوسط"
        # cleanup
        admin_session.delete(f"{API}/students/{stu['id']}")
        admin_session.delete(f"{API}/sections/{sec['id']}")


# ------------------------------------------------------------- CHAT
@pytest.fixture(scope="class")
def two_teachers(admin_session):
    u1 = f"TEST_chat_a_{uuid.uuid4().hex[:6]}"
    u2 = f"TEST_chat_b_{uuid.uuid4().hex[:6]}"
    t1 = admin_session.post(f"{API}/teachers", json={"username": u1, "password": "pass1234", "full_name": "Chat A"}).json()
    t2 = admin_session.post(f"{API}/teachers", json={"username": u2, "password": "pass1234", "full_name": "Chat B"}).json()

    sa = requests.Session()
    sa.post(f"{API}/auth/login", json={"username": u1, "password": "pass1234"})
    ra = sa.post(f"{API}/auth/login", json={"username": u1, "password": "pass1234"})
    sa.headers["Authorization"] = f"Bearer {ra.json()['token']}"

    sb = requests.Session()
    rb = sb.post(f"{API}/auth/login", json={"username": u2, "password": "pass1234"})
    sb.headers["Authorization"] = f"Bearer {rb.json()['token']}"

    yield {"t1": t1, "t2": t2, "sa": sa, "sb": sb}

    admin_session.delete(f"{API}/teachers/{t1['id']}")
    admin_session.delete(f"{API}/teachers/{t2['id']}")


class TestChat:
    def test_create_thread_and_participants(self, two_teachers):
        sa = two_teachers["sa"]
        t2 = two_teachers["t2"]
        r = sa.post(f"{API}/chat/threads", json={"name": "TEST_thread_x", "participant_ids": [t2["id"]]})
        assert r.status_code == 200, r.text
        thread = r.json()
        assert thread["name"] == "TEST_thread_x"
        assert two_teachers["t1"]["id"] in thread["participant_ids"]
        assert t2["id"] in thread["participant_ids"]

    def test_both_see_thread(self, two_teachers):
        sa, sb = two_teachers["sa"], two_teachers["sb"]
        r = sb.get(f"{API}/chat/threads")
        assert r.status_code == 200
        assert any(t["name"] == "TEST_thread_x" for t in r.json())
        r = sa.get(f"{API}/chat/threads")
        assert any(t["name"] == "TEST_thread_x" for t in r.json())

    def test_send_message_and_list(self, two_teachers):
        sa, sb = two_teachers["sa"], two_teachers["sb"]
        threads = sa.get(f"{API}/chat/threads").json()
        tid = [t for t in threads if t["name"] == "TEST_thread_x"][0]["id"]
        r = sa.post(f"{API}/chat/messages", json={"thread_id": tid, "text": "مرحبا"})
        assert r.status_code == 200, r.text
        assert r.json()["text"] == "مرحبا"

        # sb sees message
        r = sb.get(f"{API}/chat/threads/{tid}/messages")
        assert r.status_code == 200
        assert any(m["text"] == "مرحبا" for m in r.json())

        # empty text rejected
        r = sa.post(f"{API}/chat/messages", json={"thread_id": tid, "text": ""})
        assert r.status_code == 400

    def test_non_participant_forbidden(self, admin_session, two_teachers):
        # create a 3rd teacher
        u = f"TEST_chat_c_{uuid.uuid4().hex[:6]}"
        t3 = admin_session.post(f"{API}/teachers", json={"username": u, "password": "pass1234", "full_name": "Chat C"}).json()
        try:
            sc = requests.Session()
            rc = sc.post(f"{API}/auth/login", json={"username": u, "password": "pass1234"})
            sc.headers["Authorization"] = f"Bearer {rc.json()['token']}"
            threads = two_teachers["sa"].get(f"{API}/chat/threads").json()
            tid = [t for t in threads if t["name"] == "TEST_thread_x"][0]["id"]

            r = sc.get(f"{API}/chat/threads/{tid}/messages")
            assert r.status_code == 403

            r = sc.post(f"{API}/chat/messages", json={"thread_id": tid, "text": "sneak"})
            assert r.status_code == 403
        finally:
            admin_session.delete(f"{API}/teachers/{t3['id']}")

    def test_attachment_upload_and_download(self, two_teachers):
        sa, sb = two_teachers["sa"], two_teachers["sb"]
        threads = sa.get(f"{API}/chat/threads").json()
        tid = [t for t in threads if t["name"] == "TEST_thread_x"][0]["id"]
        content = b"HELLO FROM TEST FILE 12345"
        files = {"file": ("hello.txt", io.BytesIO(content), "text/plain")}
        data = {"thread_id": tid, "text": "here is a file"}
        r = sa.post(f"{API}/chat/attachments", files=files, data=data)
        assert r.status_code == 200, r.text
        mid = r.json()["id"]
        assert r.json()["filename"] == "hello.txt"
        assert r.json()["size"] == len(content)
        # file_data should not leak
        assert "file_data" not in r.json()

        # download from participant B
        r = sb.get(f"{API}/chat/messages/{mid}/download")
        assert r.status_code == 200
        assert r.content == content

    def test_download_non_participant_forbidden(self, admin_session, two_teachers):
        u = f"TEST_chat_d_{uuid.uuid4().hex[:6]}"
        t4 = admin_session.post(f"{API}/teachers", json={"username": u, "password": "pass1234", "full_name": "Chat D"}).json()
        try:
            sd = requests.Session()
            rd = sd.post(f"{API}/auth/login", json={"username": u, "password": "pass1234"})
            sd.headers["Authorization"] = f"Bearer {rd.json()['token']}"
            threads = two_teachers["sa"].get(f"{API}/chat/threads").json()
            tid = [t for t in threads if t["name"] == "TEST_thread_x"][0]["id"]
            msgs = two_teachers["sa"].get(f"{API}/chat/threads/{tid}/messages").json()
            file_msg = [m for m in msgs if m.get("filename")][0]
            r = sd.get(f"{API}/chat/messages/{file_msg['id']}/download")
            assert r.status_code == 403
        finally:
            admin_session.delete(f"{API}/teachers/{t4['id']}")
