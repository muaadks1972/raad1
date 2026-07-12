"""Iteration 12 — Runtime tests for:
- Formulas: extra_names (c1..cN) validation
- Formulas upsert: category-aware validation
- Chat: /chat/unread + /chat/threads/{tid}/read
- Seed TEST_QA_Teacher if missing
"""
import os
import time
import pytest
import requests

BASE = (os.environ.get("REACT_APP_BACKEND_URL") or
        open("/app/frontend/.env").read().split("REACT_APP_BACKEND_URL=")[1].split("\n")[0].strip()).rstrip("/")
API = f"{BASE}/api"

ADMIN = {"username": "Admin", "password": "Admin123"}
TEST_TEACHER = {"username": "testqa", "password": "Test1234", "full_name": "TEST_QA_Teacher", "subject_ids": []}


# ------------------------------------------------------------------ FIXTURES
@pytest.fixture(scope="module")
def admin():
    s = requests.Session()
    r = s.post(f"{API}/auth/login", json=ADMIN)
    assert r.status_code == 200, r.text
    tok = r.json()["token"]
    s.headers.update({"Authorization": f"Bearer {tok}"})
    s.admin_id = r.json()["user"]["id"]
    return s


@pytest.fixture(scope="module")
def test_teacher(admin):
    """Ensure TEST_QA_Teacher exists; return its id."""
    r = admin.get(f"{API}/teachers")
    teachers = r.json()
    existing = next((t for t in teachers if t.get("username") == TEST_TEACHER["username"]), None)
    if existing:
        return existing
    r = admin.post(f"{API}/teachers", json=TEST_TEACHER)
    assert r.status_code == 200, f"Create teacher failed: {r.status_code} {r.text}"
    return r.json()


@pytest.fixture(scope="module")
def teacher_session(test_teacher):
    s = requests.Session()
    r = s.post(f"{API}/auth/login", json={"username": TEST_TEACHER["username"], "password": TEST_TEACHER["password"]})
    assert r.status_code == 200, f"Teacher login failed: {r.status_code} {r.text}"
    tok = r.json()["token"]
    s.headers.update({"Authorization": f"Bearer {tok}"})
    s.teacher_id = r.json()["user"]["id"]
    return s


# ------------------------------------------------------------------ FORMULA VALIDATE
class TestFormulaValidate:
    def test_validate_with_extra_names_ok(self, admin):
        r = admin.post(f"{API}/formulas/validate", json={
            "formula": "(c1*0.3 + c2*0.7)",
            "extra_names": ["c1", "c2"],
        })
        assert r.status_code == 200
        body = r.json()
        assert body["valid"] is True
        assert body.get("error") is None

    def test_validate_without_extra_names_fails(self, admin):
        r = admin.post(f"{API}/formulas/validate", json={
            "formula": "(c1*0.3 + c2*0.7)",
        })
        assert r.status_code == 200
        body = r.json()
        assert body["valid"] is False
        assert body.get("error")

    def test_validate_basic_formula(self, admin):
        r = admin.post(f"{API}/formulas/validate", json={
            "formula": "(daily*0.3 + monthly*0.3 + exam*0.4)"
        })
        assert r.status_code == 200
        assert r.json()["valid"] is True


# ------------------------------------------------------------------ FORMULA UPSERT with category vars
class TestFormulaUpsertCategoryVars:
    """Verify that /api/formulas with c1..cN references validates against DB categories."""

    def _get_or_create_subject(self, admin):
        r = admin.get(f"{API}/subjects")
        subs = r.json()
        subj = next((s for s in subs if s["name"].startswith("TEST_QA_Subject")), None)
        if subj:
            return subj
        r = admin.post(f"{API}/subjects", json={"name": "TEST_QA_Subject", "max_score": 100})
        assert r.status_code == 200, r.text
        return r.json()

    def _clear_categories(self, admin, teacher_id, subject_id):
        r = admin.get(f"{API}/grade-categories", params={"subject_id": subject_id, "teacher_id": teacher_id})
        for c in r.json():
            admin.delete(f"{API}/grade-categories/{c['id']}")

    def test_formula_with_c1_c2_c3_when_categories_exist(self, admin):
        subj = self._get_or_create_subject(admin)
        teacher_id = admin.admin_id
        self._clear_categories(admin, teacher_id, subj["id"])
        # Create 3 categories
        for i, (name, weight) in enumerate([("أول", 30), ("ثاني", 30), ("نهائي", 40)]):
            r = admin.post(f"{API}/grade-categories", json={
                "subject_id": subj["id"],
                "name": name,
                "weight": weight,
                "teacher_id": teacher_id,
                "order": i,
            })
            assert r.status_code == 200, r.text

        # Now save formula referencing c1..c3
        r = admin.post(f"{API}/formulas", json={
            "teacher_id": teacher_id,
            "subject_id": subj["id"],
            "formula": "(c1*0.3 + c2*0.3 + c3*0.4)",
            "max_score": 100,
        })
        assert r.status_code == 200, f"Expected 200 got {r.status_code} {r.text}"
        body = r.json()
        assert body["formula"] == "(c1*0.3 + c2*0.3 + c3*0.4)"

    def test_formula_referencing_missing_cN_returns_400(self, admin):
        subj = self._get_or_create_subject(admin)
        teacher_id = admin.admin_id
        self._clear_categories(admin, teacher_id, subj["id"])
        # Create only 2 categories
        for i, (name, weight) in enumerate([("أول", 50), ("ثاني", 50)]):
            admin.post(f"{API}/grade-categories", json={
                "subject_id": subj["id"], "name": name, "weight": weight,
                "teacher_id": teacher_id, "order": i,
            })
        # Reference c1..c5 (only 2 exist)
        r = admin.post(f"{API}/formulas", json={
            "teacher_id": teacher_id,
            "subject_id": subj["id"],
            "formula": "(c1 + c2 + c3 + c4 + c5)/5",
            "max_score": 100,
        })
        assert r.status_code == 400, f"Expected 400 got {r.status_code} {r.text}"
        # Arabic error string returned in `detail`
        detail = r.json().get("detail") or ""
        assert isinstance(detail, str) and len(detail) > 0


# ------------------------------------------------------------------ CHAT UNREAD + READ
class TestChatUnreadRead:
    def test_unread_endpoint_shape(self, admin):
        r = admin.get(f"{API}/chat/unread")
        assert r.status_code == 200
        body = r.json()
        assert "total" in body
        assert "threads" in body
        assert "latest_at" in body
        assert isinstance(body["total"], int)
        assert isinstance(body["threads"], dict)

    def test_full_unread_flow(self, admin, teacher_session, test_teacher):
        # Admin creates thread with test_teacher
        r = admin.post(f"{API}/chat/threads", json={
            "name": "TEST_QA_Thread",
            "participant_ids": [test_teacher["id"]],
        })
        assert r.status_code == 200, r.text
        thread = r.json()
        tid = thread["id"]

        # Admin sends message
        r = admin.post(f"{API}/chat/messages", json={
            "thread_id": tid,
            "text": "TEST QA hello message",
        })
        assert r.status_code == 200, r.text

        # Teacher checks unread
        r = teacher_session.get(f"{API}/chat/unread")
        assert r.status_code == 200
        body = r.json()
        assert body["total"] >= 1
        assert body["threads"].get(tid, 0) >= 1

        # Teacher marks read
        r = teacher_session.post(f"{API}/chat/threads/{tid}/read")
        assert r.status_code == 200, r.text

        # Re-check unread — should be 0 for this thread
        r = teacher_session.get(f"{API}/chat/unread")
        body = r.json()
        assert body["threads"].get(tid, 0) == 0, f"Expected 0 unread after read, got {body}"

    def test_mark_read_forbidden_for_non_participant(self, admin, teacher_session):
        """Create a thread admin-only, teacher should get 403 marking read."""
        r = admin.post(f"{API}/chat/threads", json={"name": "TEST_QA_AdminOnly", "participant_ids": []})
        assert r.status_code == 200
        tid = r.json()["id"]
        r = teacher_session.post(f"{API}/chat/threads/{tid}/read")
        assert r.status_code == 403


# ------------------------------------------------------------------ AUTH SEED
class TestAuthSeed:
    def test_admin_login(self, admin):
        r = admin.get(f"{API}/auth/me")
        assert r.status_code == 200
        assert r.json()["role"] == "admin"

    def test_teacher_login(self, teacher_session):
        r = teacher_session.get(f"{API}/auth/me")
        assert r.status_code == 200
        assert r.json()["role"] == "teacher"
        assert r.json()["username"] == "testqa"
