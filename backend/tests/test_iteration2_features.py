"""Iteration 2 — teacher scoping, grade categories, lessons, schedule, backup coverage."""
import io
import json
import os

import pytest
import requests

BASE_URL = (
    os.environ.get("REACT_APP_BACKEND_URL")
    or open("/app/frontend/.env").read().split("REACT_APP_BACKEND_URL=")[1].split("\n")[0].strip()
).rstrip("/")
API = f"{BASE_URL}/api"


def _admin_session():
    s = requests.Session()
    r = s.post(f"{API}/auth/login", json={"username": "Admin", "password": "Admin123"})
    assert r.status_code == 200, r.text
    s.headers.update({"Authorization": f"Bearer {r.json()['token']}"})
    return s


# ---- fixtures ------------------------------------------------------------
@pytest.fixture(scope="module")
def admin():
    return _admin_session()


@pytest.fixture(scope="module")
def two_subjects(admin):
    s1 = admin.post(f"{API}/subjects", json={"name": "TEST_it2_math", "max_score": 100}).json()
    s2 = admin.post(f"{API}/subjects", json={"name": "TEST_it2_sci", "max_score": 100}).json()
    yield s1["id"], s2["id"]
    admin.delete(f"{API}/subjects/{s1['id']}")
    admin.delete(f"{API}/subjects/{s2['id']}")


@pytest.fixture(scope="module")
def teacher_a(admin, two_subjects):
    """Teacher linked to only subject 1."""
    sub1, _ = two_subjects
    r = admin.post(f"{API}/teachers", json={
        "username": "TEST_it2_tA", "password": "pass1234", "full_name": "TEST TA", "subject_ids": [sub1]
    })
    assert r.status_code == 200, r.text
    tid = r.json()["id"]
    # Login and get their session
    s = requests.Session()
    lr = s.post(f"{API}/auth/login", json={"username": "TEST_it2_tA", "password": "pass1234"})
    assert lr.status_code == 200
    s.headers.update({"Authorization": f"Bearer {lr.json()['token']}"})
    yield {"id": tid, "session": s}
    admin.delete(f"{API}/teachers/{tid}")


@pytest.fixture(scope="module")
def teacher_b(admin, two_subjects):
    """Teacher linked to only subject 2."""
    _, sub2 = two_subjects
    r = admin.post(f"{API}/teachers", json={
        "username": "TEST_it2_tB", "password": "pass1234", "full_name": "TEST TB", "subject_ids": [sub2]
    })
    assert r.status_code == 200, r.text
    tid = r.json()["id"]
    s = requests.Session()
    lr = s.post(f"{API}/auth/login", json={"username": "TEST_it2_tB", "password": "pass1234"})
    assert lr.status_code == 200
    s.headers.update({"Authorization": f"Bearer {lr.json()['token']}"})
    yield {"id": tid, "session": s}
    admin.delete(f"{API}/teachers/{tid}")


@pytest.fixture(scope="module")
def two_sections(admin, teacher_a):
    """Section A: linked to teacher_a; Section B: not linked."""
    sa = admin.post(f"{API}/sections", json={"name": "TEST_it2_secA", "teacher_ids": [teacher_a["id"]]}).json()
    sb = admin.post(f"{API}/sections", json={"name": "TEST_it2_secB", "teacher_ids": []}).json()
    yield sa["id"], sb["id"]
    admin.delete(f"{API}/sections/{sa['id']}")
    admin.delete(f"{API}/sections/{sb['id']}")


# ---- Subjects scoping ----------------------------------------------------
class TestSubjectScoping:
    def test_admin_sees_all_subjects(self, admin, two_subjects):
        sub1, sub2 = two_subjects
        r = admin.get(f"{API}/subjects")
        assert r.status_code == 200
        ids = [s["id"] for s in r.json()]
        assert sub1 in ids and sub2 in ids

    def test_teacher_sees_only_linked_subject(self, teacher_a, two_subjects):
        sub1, sub2 = two_subjects
        r = teacher_a["session"].get(f"{API}/subjects")
        assert r.status_code == 200
        ids = [s["id"] for s in r.json()]
        assert sub1 in ids
        assert sub2 not in ids


# ---- Sections scoping ----------------------------------------------------
class TestSectionScoping:
    def test_admin_sees_all_sections(self, admin, two_sections):
        sa, sb = two_sections
        r = admin.get(f"{API}/sections")
        ids = [s["id"] for s in r.json()]
        assert sa in ids and sb in ids

    def test_teacher_sees_only_linked_sections(self, teacher_a, two_sections):
        sa, sb = two_sections
        r = teacher_a["session"].get(f"{API}/sections")
        assert r.status_code == 200
        ids = [s["id"] for s in r.json()]
        assert sa in ids
        assert sb not in ids


# ---- Students scoping ---------------------------------------------------
class TestStudentScoping:
    def test_teacher_students_scoped_by_sections(self, admin, teacher_a, two_sections):
        sa, sb = two_sections
        st_a = admin.post(f"{API}/students", json={"full_name": "TEST_it2_stA", "section_id": sa}).json()
        st_b = admin.post(f"{API}/students", json={"full_name": "TEST_it2_stB", "section_id": sb}).json()
        try:
            # admin sees both without filter
            r = admin.get(f"{API}/students")
            ids = [s["id"] for s in r.json()]
            assert st_a["id"] in ids and st_b["id"] in ids

            # teacher_a with no filter -> only students in linked sections
            r = teacher_a["session"].get(f"{API}/students")
            assert r.status_code == 200
            ids = [s["id"] for s in r.json()]
            assert st_a["id"] in ids
            assert st_b["id"] not in ids
        finally:
            admin.delete(f"{API}/students/{st_a['id']}")
            admin.delete(f"{API}/students/{st_b['id']}")


# ---- Grades scoping ------------------------------------------------------
class TestGradesScoping:
    def test_teacher_sees_all_grades_in_assigned_subject_and_section(self, admin, teacher_a, teacher_b, two_subjects, two_sections):
        """Iteration 5 P0#3: teacher visibility scoped by subject_ids+section_ids (not by grade creator).
        A teacher assigned to (subject sub1, section sa) sees BOTH self-created and admin-created grades
        that match their (subject, section). Other teachers see nothing."""
        sub1, _ = two_subjects
        sa, _ = two_sections
        stu = admin.post(f"{API}/students", json={"full_name": "TEST_it2_gradeStu", "section_id": sa}).json()
        # teacher_a creates a grade
        gA = teacher_a["session"].post(f"{API}/grades", json={
            "student_id": stu["id"], "subject_id": sub1, "section_id": sa,
            "grade_type": "daily", "score": 8, "exam_date": "2026-01-10"
        })
        assert gA.status_code == 200, gA.text
        gA_id = gA.json()["id"]
        # admin creates a grade (teacher_id = admin id) in the SAME subject+section
        gAdmin = admin.post(f"{API}/grades", json={
            "student_id": stu["id"], "subject_id": sub1, "section_id": sa,
            "grade_type": "exam", "score": 40, "exam_date": "2026-01-15"
        }).json()

        try:
            # teacher_a should see BOTH gA and gAdmin (both are in teacher_a's assigned subject+section)
            r = teacher_a["session"].get(f"{API}/grades", params={"student_id": stu["id"]})
            assert r.status_code == 200
            ids = [g["id"] for g in r.json()]
            assert gA_id in ids
            assert gAdmin["id"] in ids  # new spec: visible because subject+section match

            # teacher_b sees neither (not assigned to sub1 or sa)
            r = teacher_b["session"].get(f"{API}/grades", params={"student_id": stu["id"]})
            assert r.status_code == 200
            ids = [g["id"] for g in r.json()]
            assert gA_id not in ids and gAdmin["id"] not in ids

            # admin sees both
            r = admin.get(f"{API}/grades", params={"student_id": stu["id"]})
            ids = [g["id"] for g in r.json()]
            assert gA_id in ids and gAdmin["id"] in ids
        finally:
            admin.delete(f"{API}/students/{stu['id']}")


# ---- Grade Categories ----------------------------------------------------
class TestGradeCategories:
    def test_crud_and_scoping(self, admin, teacher_a, teacher_b, two_subjects):
        sub1, sub2 = two_subjects
        # teacher_a creates a category for sub1 (their own subject)
        c1 = teacher_a["session"].post(f"{API}/grade-categories", json={
            "subject_id": sub1, "name": "TEST_it2_cat1", "weight": 30, "max_score": 100, "order": 0
        })
        assert c1.status_code == 200, c1.text
        assert c1.json()["teacher_id"] == teacher_a["id"]
        assert c1.json()["weight"] == 30
        c1_id = c1.json()["id"]

        # teacher_a cannot create a category for another teacher
        forbidden = teacher_a["session"].post(f"{API}/grade-categories", json={
            "subject_id": sub1, "name": "TEST_it2_cheat", "weight": 10, "teacher_id": teacher_b["id"]
        })
        assert forbidden.status_code == 403

        # admin creates a category for teacher_b
        c2 = admin.post(f"{API}/grade-categories", json={
            "subject_id": sub2, "name": "TEST_it2_cat2", "weight": 20, "teacher_id": teacher_b["id"], "order": 1
        })
        assert c2.status_code == 200
        c2_id = c2.json()["id"]

        try:
            # teacher_a list -> only own
            r = teacher_a["session"].get(f"{API}/grade-categories")
            ids = [c["id"] for c in r.json()]
            assert c1_id in ids and c2_id not in ids

            # teacher_b list -> only own
            r = teacher_b["session"].get(f"{API}/grade-categories")
            ids = [c["id"] for c in r.json()]
            assert c2_id in ids and c1_id not in ids

            # admin filter by teacher_id
            r = admin.get(f"{API}/grade-categories", params={"teacher_id": teacher_a["id"]})
            ids = [c["id"] for c in r.json()]
            assert c1_id in ids and c2_id not in ids

            # teacher_a cannot patch teacher_b's category
            r = teacher_a["session"].patch(f"{API}/grade-categories/{c2_id}", json={
                "subject_id": sub2, "name": "hacked", "weight": 1
            })
            assert r.status_code == 403

            # teacher_a can patch own
            r = teacher_a["session"].patch(f"{API}/grade-categories/{c1_id}", json={
                "subject_id": sub1, "name": "TEST_it2_cat1_upd", "weight": 25
            })
            assert r.status_code == 200
            assert r.json()["weight"] == 25
            assert r.json()["name"] == "TEST_it2_cat1_upd"

            # teacher_a cannot delete teacher_b's category
            r = teacher_a["session"].delete(f"{API}/grade-categories/{c2_id}")
            assert r.status_code == 403
        finally:
            admin.delete(f"{API}/grade-categories/{c1_id}")
            admin.delete(f"{API}/grade-categories/{c2_id}")

    def test_grade_accepts_category_id(self, admin, teacher_a, two_subjects, two_sections):
        sub1, _ = two_subjects
        sa, _ = two_sections
        stu = admin.post(f"{API}/students", json={"full_name": "TEST_it2_catStu", "section_id": sa}).json()
        c = teacher_a["session"].post(f"{API}/grade-categories", json={
            "subject_id": sub1, "name": "TEST_it2_catX", "weight": 40, "max_score": 40
        }).json()
        try:
            r = teacher_a["session"].post(f"{API}/grades", json={
                "student_id": stu["id"], "subject_id": sub1, "section_id": sa,
                "grade_type": "daily", "score": 35, "exam_date": "2026-01-11",
                "category_id": c["id"],
            })
            assert r.status_code == 200, r.text
            assert r.json()["category_id"] == c["id"]

            # GET-verify persisted
            r = teacher_a["session"].get(f"{API}/grades", params={"student_id": stu["id"]})
            got = [g for g in r.json() if g.get("category_id") == c["id"]]
            assert len(got) == 1
            assert got[0]["score"] == 35
        finally:
            admin.delete(f"{API}/students/{stu['id']}")
            admin.delete(f"{API}/grade-categories/{c['id']}")


# ---- Lessons -------------------------------------------------------------
class TestLessons:
    def test_lesson_crud_and_ownership(self, admin, teacher_a, teacher_b, two_subjects):
        sub1, _ = two_subjects
        # teacher_a creates
        r = teacher_a["session"].post(f"{API}/lessons", json={
            "title": "TEST_it2_lesson", "url": "https://example.com/l1",
            "description": "desc", "subject_id": sub1
        })
        assert r.status_code == 200, r.text
        lid = r.json()["id"]
        assert r.json()["teacher_id"] == teacher_a["id"]

        try:
            # teacher_a lists own -> present
            r = teacher_a["session"].get(f"{API}/lessons")
            assert any(x["id"] == lid for x in r.json())

            # teacher_b cannot see teacher_a's lessons
            r = teacher_b["session"].get(f"{API}/lessons")
            assert not any(x["id"] == lid for x in r.json())

            # teacher_b cannot patch
            r = teacher_b["session"].patch(f"{API}/lessons/{lid}", json={
                "title": "hacked", "url": "x"
            })
            assert r.status_code == 403

            # teacher_b cannot delete
            r = teacher_b["session"].delete(f"{API}/lessons/{lid}")
            assert r.status_code == 403

            # teacher_a patches
            r = teacher_a["session"].patch(f"{API}/lessons/{lid}", json={
                "title": "TEST_it2_lesson_upd", "url": "https://example.com/l1"
            })
            assert r.status_code == 200
            assert r.json()["title"] == "TEST_it2_lesson_upd"

            # admin can see all lessons of a teacher via teacher_id
            r = admin.get(f"{API}/lessons", params={"teacher_id": teacher_a["id"]})
            assert any(x["id"] == lid for x in r.json())
        finally:
            teacher_a["session"].delete(f"{API}/lessons/{lid}")


# ---- Schedule ------------------------------------------------------------
class TestSchedule:
    def test_admin_upsert_and_teacher_read(self, admin, teacher_a, teacher_b, two_subjects, two_sections):
        sub1, _ = two_subjects
        sa, _ = two_sections
        # teacher cannot create schedule
        r = teacher_a["session"].post(f"{API}/schedule", json={
            "teacher_id": teacher_a["id"], "day": 0, "period": 1
        })
        assert r.status_code == 403

        # admin creates entry
        r = admin.post(f"{API}/schedule", json={
            "teacher_id": teacher_a["id"], "day": 1, "period": 2,
            "subject_id": sub1, "section_id": sa, "room": "A1",
            "start_time": "08:00", "end_time": "08:45",
        })
        assert r.status_code == 200, r.text
        entry_id = r.json()["id"]
        assert r.json()["teacher_id"] == teacher_a["id"]
        assert r.json()["room"] == "A1"

        try:
            # Upsert same (teacher_id, day, period) should return same id
            r2 = admin.post(f"{API}/schedule", json={
                "teacher_id": teacher_a["id"], "day": 1, "period": 2,
                "subject_id": sub1, "section_id": sa, "room": "B2",
            })
            assert r2.status_code == 200
            assert r2.json()["id"] == entry_id
            assert r2.json()["room"] == "B2"

            # teacher_a reads own schedule
            r = teacher_a["session"].get(f"{API}/schedule")
            ids = [e["id"] for e in r.json()]
            assert entry_id in ids

            # teacher_b sees no entry belonging to teacher_a
            r = teacher_b["session"].get(f"{API}/schedule")
            ids = [e["id"] for e in r.json()]
            assert entry_id not in ids

            # admin can pass teacher_id filter
            r = admin.get(f"{API}/schedule", params={"teacher_id": teacher_a["id"]})
            ids = [e["id"] for e in r.json()]
            assert entry_id in ids
        finally:
            admin.delete(f"{API}/schedule/{entry_id}")

        # After delete, no longer listed
        r = admin.get(f"{API}/schedule", params={"teacher_id": teacher_a["id"]})
        assert entry_id not in [e["id"] for e in r.json()]


# ---- Backup coverage of new collections ----------------------------------
class TestBackupCoverage:
    def test_backup_includes_new_collections(self, admin):
        r = admin.get(f"{API}/backup/create")
        assert r.status_code == 200
        dump = json.loads(r.content.decode("utf-8"))
        data = dump.get("data", {})
        for c in ["grade_categories", "lessons", "schedule"]:
            assert c in data, f"Missing collection {c} in backup"
