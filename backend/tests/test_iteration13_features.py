"""
Iteration 13 backend tests.
Covers:
  - GET /api/system/db-info (admin 200, teacher 403, structure of response)
  - POST /api/snapshots (create x2), GET /api/snapshots (list)
  - GET /api/snapshots/{sid}/search — empty q returns all (<=200); partial q filters; results structure
  - POST /api/sections with unified name 'الأول متوسط - أ' + grade_level identical, teacher_ids=[]
"""
import os
import pytest
import requests
from conftest import API


# ---------- helpers ----------
def _teacher_session(admin_session):
    """Login as testqa/Test1234 seeded teacher; skip if not available."""
    tsess = requests.Session()
    r = tsess.post(f"{API}/auth/login", json={"username": "testqa", "password": "Test1234"})
    if r.status_code != 200:
        # try to (re)create via admin
        payload = {"username": "testqa", "password": "Test1234", "full_name": "TEST_QA_Teacher"}
        admin_session.post(f"{API}/teachers", json=payload)
        r = tsess.post(f"{API}/auth/login", json={"username": "testqa", "password": "Test1234"})
    if r.status_code != 200:
        pytest.skip("Cannot login teacher testqa/Test1234")
    tsess.headers.update({"Authorization": f"Bearer {r.json()['token']}"})
    return tsess


# ---------- /api/system/db-info ----------
class TestDbInfo:
    def test_db_info_admin_ok(self, admin_session):
        r = admin_session.get(f"{API}/system/db-info")
        assert r.status_code == 200, r.text
        d = r.json()
        for k in ["db_name", "host", "size_bytes", "storage_bytes",
                  "collections_count", "objects_count", "collections"]:
            assert k in d, f"missing key {k}"
        assert isinstance(d["collections"], list)
        assert d["collections_count"] >= 1
        # per-collection structure
        c0 = d["collections"][0]
        for k in ["name", "count", "size_bytes", "storage_bytes"]:
            assert k in c0, f"missing collection key {k}"
        # sanity — db_name matches env
        assert d["db_name"]  # non-empty

    def test_db_info_teacher_forbidden(self, admin_session):
        tsess = _teacher_session(admin_session)
        r = tsess.get(f"{API}/system/db-info")
        assert r.status_code == 403, f"expected 403, got {r.status_code} {r.text}"


# ---------- /api/snapshots (create + list) ----------
class TestSnapshots:
    created_ids = []

    def test_create_snapshot_a(self, admin_session):
        r = admin_session.post(f"{API}/snapshots", json={"name": "TEST_QA_Snapshot"})
        assert r.status_code in (200, 201), r.text
        d = r.json()
        assert d.get("name") == "TEST_QA_Snapshot"
        assert "id" in d
        TestSnapshots.created_ids.append(d["id"])

    def test_create_snapshot_b(self, admin_session):
        r = admin_session.post(f"{API}/snapshots", json={"name": "TEST_QA_Snapshot_2"})
        assert r.status_code in (200, 201), r.text
        d = r.json()
        assert d.get("name") == "TEST_QA_Snapshot_2"
        TestSnapshots.created_ids.append(d["id"])

    def test_list_snapshots(self, admin_session):
        r = admin_session.get(f"{API}/snapshots")
        assert r.status_code == 200, r.text
        items = r.json()
        assert isinstance(items, list)
        names = [x.get("name") for x in items]
        assert "TEST_QA_Snapshot" in names
        assert "TEST_QA_Snapshot_2" in names


# ---------- /api/snapshots/{sid}/search ----------
class TestSnapshotSearch:
    def _ensure_snapshot(self, admin_session):
        r = admin_session.get(f"{API}/snapshots")
        items = r.json() if r.status_code == 200 else []
        for it in items:
            if it.get("name") == "TEST_QA_Snapshot":
                return it["id"]
        cr = admin_session.post(f"{API}/snapshots", json={"name": "TEST_QA_Snapshot"})
        assert cr.status_code in (200, 201), cr.text
        return cr.json()["id"]

    def test_search_empty_q_returns_shape(self, admin_session):
        sid = self._ensure_snapshot(admin_session)
        r = admin_session.get(f"{API}/snapshots/{sid}/search", params={"q": ""})
        assert r.status_code == 200, r.text
        d = r.json()
        for k in ["snapshot_name", "count", "results"]:
            assert k in d, f"missing key {k}"
        assert d["snapshot_name"] == "TEST_QA_Snapshot"
        assert isinstance(d["results"], list)
        assert d["count"] == len(d["results"])
        # cap at 200
        assert len(d["results"]) <= 200
        # If results exist, check inner shape
        if d["results"]:
            r0 = d["results"][0]
            assert "student" in r0 and "grades" in r0 and "grades_count" in r0
            s = r0["student"]
            for k in ["full_name", "student_number", "section"]:
                assert k in s, f"missing student key {k}"
            if r0["grades"]:
                g0 = r0["grades"][0]
                for k in ["subject", "section", "grade_type", "category", "score", "exam_date", "note"]:
                    assert k in g0, f"missing grade key {k}"

    def test_search_partial_name(self, admin_session):
        sid = self._ensure_snapshot(admin_session)
        # Ensure at least one student in DB before creating a follow-up snapshot with data
        # First get list of students (post-snapshot they might have been kept)
        stu = admin_session.get(f"{API}/students").json()
        if not stu:
            # nothing to search — verify empty behavior
            r = admin_session.get(f"{API}/snapshots/{sid}/search", params={"q": "zzzzzzz_no_match"})
            assert r.status_code == 200
            assert r.json()["count"] == 0
            pytest.skip("No students to test partial-name search")

        # Take first char of a student name from LATEST snapshot data
        all_r = admin_session.get(f"{API}/snapshots/{sid}/search", params={"q": ""}).json()
        if all_r["count"] == 0:
            pytest.skip("Snapshot has no students to search")
        target_name = all_r["results"][0]["student"]["full_name"] or ""
        # Use first 2 chars
        needle = target_name[:2] if len(target_name) >= 2 else target_name
        if not needle:
            pytest.skip("Empty student name — cannot form needle")
        r2 = admin_session.get(f"{API}/snapshots/{sid}/search", params={"q": needle})
        assert r2.status_code == 200, r2.text
        d2 = r2.json()
        assert d2["count"] >= 1
        # All results must contain needle in name or number (case-insensitive)
        for res in d2["results"]:
            nm = (res["student"]["full_name"] or "").lower()
            num = (res["student"]["student_number"] or "").lower()
            assert needle.lower() in nm or needle.lower() in num

    def test_search_no_match(self, admin_session):
        sid = self._ensure_snapshot(admin_session)
        r = admin_session.get(f"{API}/snapshots/{sid}/search", params={"q": "zzz_impossible_needle_qa"})
        assert r.status_code == 200
        assert r.json()["count"] == 0


# ---------- /api/sections with unified name ----------
class TestSectionsUnified:
    created_ids = []

    def test_create_section_unified_name(self, admin_session):
        payload = {"name": "الأول متوسط - أ", "grade_level": "الأول متوسط - أ", "teacher_ids": []}
        r = admin_session.post(f"{API}/sections", json=payload)
        # Depending on backend, uniqueness may reject if already exists — try to make unique
        if r.status_code >= 400:
            payload["name"] = "TEST_QA_Stage - أ"
            payload["grade_level"] = "TEST_QA_Stage - أ"
            r = admin_session.post(f"{API}/sections", json=payload)
        assert r.status_code in (200, 201), r.text
        d = r.json()
        assert "id" in d
        assert d.get("name") == payload["name"]
        TestSectionsUnified.created_ids.append(d["id"])

    def test_list_includes_created(self, admin_session):
        if not TestSectionsUnified.created_ids:
            pytest.skip("No section created")
        r = admin_session.get(f"{API}/sections")
        assert r.status_code == 200
        ids = [s["id"] for s in r.json()]
        assert TestSectionsUnified.created_ids[0] in ids


# ---------- cleanup ----------
def test_zz_cleanup(admin_session):
    # Delete test snapshots
    r = admin_session.get(f"{API}/snapshots")
    if r.status_code == 200:
        for it in r.json():
            if it.get("name", "").startswith("TEST_QA_Snapshot"):
                admin_session.delete(f"{API}/snapshots/{it['id']}")
    # Delete test sections
    r = admin_session.get(f"{API}/sections")
    if r.status_code == 200:
        for s in r.json():
            nm = s.get("name") or ""
            if nm.startswith("TEST_QA_Stage") or nm == "الأول متوسط - أ" and s["id"] in TestSectionsUnified.created_ids:
                admin_session.delete(f"{API}/sections/{s['id']}")
