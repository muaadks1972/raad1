"""Iteration 11 smoke tests — post docx v9->v8 downgrade & requirements.txt cleanup.

Verifies backend still works cleanly after removing litellm/emergentintegrations
from requirements.txt. Auth + core admin endpoints.
"""
import os
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "").rstrip("/")
API = f"{BASE_URL}/api"


# --- Auth smoke ---
def test_login_success_returns_token():
    r = requests.post(f"{API}/auth/login", json={"username": "Admin", "password": "Admin123"})
    assert r.status_code == 200, r.text
    data = r.json()
    assert "token" in data and isinstance(data["token"], str) and len(data["token"]) > 10
    assert "user" in data
    assert data["user"]["username"] == "Admin"


def test_login_wrong_password_returns_401():
    r = requests.post(f"{API}/auth/login", json={"username": "Admin", "password": "wrong-pass-xyz"})
    assert r.status_code == 401


def test_auth_me_returns_admin(admin_session):
    r = admin_session.get(f"{API}/auth/me")
    assert r.status_code == 200, r.text
    data = r.json()
    assert data.get("role") == "admin"
    assert data.get("username") == "Admin"


# --- Core admin endpoints smoke ---
def test_get_students_returns_list(admin_session):
    r = admin_session.get(f"{API}/students")
    assert r.status_code == 200, r.text
    assert isinstance(r.json(), list)


def test_get_subjects_returns_list(admin_session):
    r = admin_session.get(f"{API}/subjects")
    assert r.status_code == 200, r.text
    assert isinstance(r.json(), list)


def test_get_sections_returns_list(admin_session):
    r = admin_session.get(f"{API}/sections")
    assert r.status_code == 200, r.text
    assert isinstance(r.json(), list)


# --- Backend imports smoke (no litellm/emergentintegrations imported) ---
def test_backend_health_root_reachable():
    # simple GET on /api/auth/me without auth should 401 (proves service is up and routing works)
    r = requests.get(f"{API}/auth/me")
    assert r.status_code in (401, 403)
