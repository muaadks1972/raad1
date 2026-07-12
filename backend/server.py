"""Grade Report Backend — FastAPI + MongoDB.

نظام تسجيل الدرجات وسجل المتابعة — متوسطة كريمة أل البيت
تطوير المهندس معاد كاظم
"""
from dotenv import load_dotenv
from pathlib import Path

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

import os
import io
import uuid
import json
import sqlite3
import zipfile
import tempfile
import logging
import csv
from datetime import datetime, timezone
from typing import Optional, List, Dict, Any

from fastapi import FastAPI, APIRouter, HTTPException, Depends, Request, Response, UploadFile, File, Form
from fastapi.responses import StreamingResponse
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, Field, ConfigDict
from simpleeval import SimpleEval, NameNotDefined, InvalidExpression
import openpyxl

from auth_utils import (
    hash_password,
    verify_password,
    create_access_token,
    decode_token,
    extract_token,
)

# ------------------------------------------------------------------ DB
mongo_url = os.environ["MONGO_URL"]
client = AsyncIOMotorClient(mongo_url)
DB_NAME = os.environ["DB_NAME"]
db = client[DB_NAME]

app = FastAPI(title="Grade Report API")
api = APIRouter(prefix="/api")

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("grade-report")


# ------------------------------------------------------------------ HELPERS
def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def new_id() -> str:
    return str(uuid.uuid4())


def clean(doc: Optional[dict]) -> Optional[dict]:
    """Strip Mongo internals from a document."""
    if not doc:
        return None
    doc.pop("_id", None)
    doc.pop("password_hash", None)
    return doc


def clean_list(docs: List[dict]) -> List[dict]:
    return [clean(d) for d in docs if d]


# ------------------------------------------------------------------ AUTH DEP
async def current_user(request: Request) -> dict:
    token = extract_token(request)
    payload = decode_token(token)
    user = await db.users.find_one({"id": payload["sub"]})
    if not user:
        raise HTTPException(status_code=401, detail="المستخدم غير موجود")
    return clean(user)


async def require_admin(user: dict = Depends(current_user)) -> dict:
    if user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="مقتصر على المدير")
    return user


# ------------------------------------------------------------------ MODELS
class LoginIn(BaseModel):
    username: str
    password: str


class ChangePasswordIn(BaseModel):
    current_password: str
    new_password: Optional[str] = None
    new_username: Optional[str] = None


class TeacherIn(BaseModel):
    username: str
    password: str
    full_name: str
    subject_ids: List[str] = []


class TeacherUpdate(BaseModel):
    full_name: Optional[str] = None
    subject_ids: Optional[List[str]] = None
    password: Optional[str] = None


class SubjectIn(BaseModel):
    name: str
    max_score: float = 100
    color_thresholds: Optional[Dict[str, float]] = None  # {excellent, good, medium, weak}


class SectionIn(BaseModel):
    name: str  # e.g., "الأول متوسط - أ"
    grade_level: Optional[str] = None
    teacher_ids: List[str] = []  # subject teachers linked


class StudentIn(BaseModel):
    full_name: str
    section_id: Optional[str] = None
    student_number: Optional[str] = None
    grade_level: Optional[str] = None  # مرحلة الطالب


class StudentUpdate(BaseModel):
    full_name: Optional[str] = None
    section_id: Optional[str] = None
    student_number: Optional[str] = None
    grade_level: Optional[str] = None


class GradeIn(BaseModel):
    student_id: str
    subject_id: str
    section_id: str
    grade_type: str  # daily | monthly | exam | category
    score: float
    exam_date: str
    note: Optional[str] = None
    category_id: Optional[str] = None


class GradeUpdate(BaseModel):
    grade_type: Optional[str] = None
    score: Optional[float] = None
    exam_date: Optional[str] = None
    note: Optional[str] = None
    category_id: Optional[str] = None


class FormulaIn(BaseModel):
    teacher_id: str
    subject_id: str
    formula: str  # expression using: daily, monthly, exam, max
    max_score: Optional[float] = None
    thresholds: Optional[Dict[str, float]] = None  # {excellent, good, medium, weak}


class CustomReportIn(BaseModel):
    section_ids: List[str] = []
    subject_ids: List[str] = []
    grade_types: List[str] = []
    teacher_ids: List[str] = []
    date_from: Optional[str] = None
    date_to: Optional[str] = None
    columns: List[str] = []


# ------------------------------------------------------------------ STARTUP
@app.on_event("startup")
async def startup():
    await db.users.create_index("username", unique=True)
    await db.students.create_index([("section_id", 1)])
    await db.grades.create_index([("student_id", 1), ("subject_id", 1)])

    admin_username = os.environ.get("ADMIN_USERNAME", "Admin")
    admin_password = os.environ.get("ADMIN_PASSWORD", "Admin123")
    existing = await db.users.find_one({"username": admin_username})
    if existing is None:
        await db.users.insert_one({
            "id": new_id(),
            "username": admin_username,
            "password_hash": hash_password(admin_password),
            "full_name": "مدير النظام",
            "role": "admin",
            "created_at": now_iso(),
        })
        logger.info("Seeded admin user")
    elif not verify_password(admin_password, existing.get("password_hash", "")):
        await db.users.update_one(
            {"username": admin_username},
            {"$set": {"password_hash": hash_password(admin_password)}},
        )


@app.on_event("shutdown")
async def shutdown():
    client.close()


# ------------------------------------------------------------------ AUTH
@api.post("/auth/login")
async def login(body: LoginIn, response: Response):
    user = await db.users.find_one({"username": body.username})
    if not user or not verify_password(body.password, user.get("password_hash", "")):
        raise HTTPException(status_code=401, detail="اسم المستخدم أو كلمة المرور غير صحيحة")
    token = create_access_token(user["id"], user["username"], user["role"])
    response.set_cookie(
        key="access_token",
        value=token,
        httponly=True,
        secure=False,
        samesite="lax",
        max_age=43200,
        path="/",
    )
    return {"token": token, "user": clean(user)}


@api.get("/auth/me")
async def me(user: dict = Depends(current_user)):
    return user


@api.post("/auth/logout")
async def logout(response: Response):
    response.delete_cookie("access_token", path="/")
    return {"ok": True}


@api.post("/auth/change-password")
async def change_password(body: ChangePasswordIn, user: dict = Depends(current_user)):
    doc = await db.users.find_one({"id": user["id"]})
    if not verify_password(body.current_password, doc["password_hash"]):
        raise HTTPException(status_code=400, detail="كلمة المرور الحالية غير صحيحة")
    updates: dict = {}
    if body.new_password:
        if len(body.new_password) < 4:
            raise HTTPException(status_code=400, detail="كلمة المرور قصيرة جداً")
        updates["password_hash"] = hash_password(body.new_password)
    if body.new_username and body.new_username != user["username"]:
        if await db.users.find_one({"username": body.new_username}):
            raise HTTPException(status_code=400, detail="اسم المستخدم مستخدم بالفعل")
        updates["username"] = body.new_username
    if updates:
        await db.users.update_one({"id": user["id"]}, {"$set": updates})
    updated = await db.users.find_one({"id": user["id"]})
    return clean(updated)


# ------------------------------------------------------------------ TEACHERS
@api.get("/teachers")
async def list_teachers(user: dict = Depends(current_user)):
    docs = await db.users.find({"role": "teacher"}).to_list(500)
    return clean_list(docs)


@api.post("/teachers")
async def create_teacher(body: TeacherIn, admin: dict = Depends(require_admin)):
    if await db.users.find_one({"username": body.username}):
        raise HTTPException(status_code=400, detail="اسم المستخدم موجود مسبقاً")
    doc = {
        "id": new_id(),
        "username": body.username,
        "password_hash": hash_password(body.password),
        "full_name": body.full_name,
        "subject_ids": body.subject_ids,
        "role": "teacher",
        "created_at": now_iso(),
    }
    await db.users.insert_one(doc)
    return clean(doc)


@api.patch("/teachers/{teacher_id}")
async def update_teacher(teacher_id: str, body: TeacherUpdate, admin: dict = Depends(require_admin)):
    updates: dict = {}
    if body.full_name is not None:
        updates["full_name"] = body.full_name
    if body.subject_ids is not None:
        updates["subject_ids"] = body.subject_ids
    if body.password:
        updates["password_hash"] = hash_password(body.password)
    if updates:
        await db.users.update_one({"id": teacher_id, "role": "teacher"}, {"$set": updates})
    doc = await db.users.find_one({"id": teacher_id})
    if not doc:
        raise HTTPException(status_code=404, detail="غير موجود")
    return clean(doc)


@api.delete("/teachers/{teacher_id}")
async def delete_teacher(teacher_id: str, admin: dict = Depends(require_admin)):
    await db.users.delete_one({"id": teacher_id, "role": "teacher"})
    return {"ok": True}


# ------------------------------------------------------------------ SUBJECTS
async def _teacher_subject_ids(user: dict) -> Optional[List[str]]:
    """Return list of subject IDs for a teacher (None for admin = all)."""
    if user.get("role") == "admin":
        return None
    doc = await db.users.find_one({"id": user["id"]})
    return (doc or {}).get("subject_ids") or []


async def _teacher_section_ids(user: dict) -> Optional[List[str]]:
    if user.get("role") == "admin":
        return None
    docs = await db.sections.find({"teacher_ids": user["id"]}).to_list(500)
    return [d["id"] for d in docs]


@api.get("/subjects")
async def list_subjects(user: dict = Depends(current_user)):
    q: dict = {}
    ids = await _teacher_subject_ids(user)
    if ids is not None:
        q["id"] = {"$in": ids}
    docs = await db.subjects.find(q).to_list(500)
    return clean_list(docs)


@api.post("/subjects")
async def create_subject(body: SubjectIn, admin: dict = Depends(require_admin)):
    doc = {
        "id": new_id(),
        "name": body.name,
        "max_score": body.max_score,
        "color_thresholds": body.color_thresholds or {"excellent": 90, "good": 75, "medium": 60, "weak": 50},
        "created_at": now_iso(),
    }
    await db.subjects.insert_one(doc)
    return clean(doc)


@api.patch("/subjects/{subject_id}")
async def update_subject(subject_id: str, body: SubjectIn, admin: dict = Depends(require_admin)):
    await db.subjects.update_one({"id": subject_id}, {"$set": body.model_dump()})
    doc = await db.subjects.find_one({"id": subject_id})
    return clean(doc)


@api.delete("/subjects/{subject_id}")
async def delete_subject(subject_id: str, admin: dict = Depends(require_admin)):
    await db.subjects.delete_one({"id": subject_id})
    return {"ok": True}


# ------------------------------------------------------------------ SECTIONS
@api.get("/sections")
async def list_sections(user: dict = Depends(current_user)):
    q: dict = {}
    if user.get("role") == "teacher":
        q["teacher_ids"] = user["id"]
    docs = await db.sections.find(q).to_list(500)
    return clean_list(docs)


@api.post("/sections")
async def create_section(body: SectionIn, admin: dict = Depends(require_admin)):
    doc = {
        "id": new_id(),
        "name": body.name,
        "grade_level": body.grade_level,
        "teacher_ids": body.teacher_ids,
        "created_at": now_iso(),
    }
    await db.sections.insert_one(doc)
    return clean(doc)


@api.patch("/sections/{section_id}")
async def update_section(section_id: str, body: SectionIn, admin: dict = Depends(require_admin)):
    await db.sections.update_one({"id": section_id}, {"$set": body.model_dump()})
    doc = await db.sections.find_one({"id": section_id})
    return clean(doc)


@api.delete("/sections/{section_id}")
async def delete_section(section_id: str, admin: dict = Depends(require_admin)):
    await db.sections.delete_one({"id": section_id})
    return {"ok": True}


# ------------------------------------------------------------------ STUDENTS
@api.get("/students")
async def list_students(section_id: Optional[str] = None, user: dict = Depends(current_user)):
    q: dict = {}
    if section_id:
        q["section_id"] = section_id
    elif user.get("role") == "teacher":
        sec_ids = await _teacher_section_ids(user)
        q["section_id"] = {"$in": sec_ids or []}
    docs = await db.students.find(q).sort("full_name", 1).to_list(2000)
    return clean_list(docs)


@api.post("/students")
async def create_student(body: StudentIn, user: dict = Depends(current_user)):
    doc = {
        "id": new_id(),
        "full_name": body.full_name,
        "section_id": body.section_id,
        "student_number": body.student_number,
        "grade_level": body.grade_level,
        "created_at": now_iso(),
    }
    await db.students.insert_one(doc)
    return clean(doc)


@api.patch("/students/{student_id}")
async def update_student(student_id: str, body: StudentUpdate, user: dict = Depends(current_user)):
    updates = {k: v for k, v in body.model_dump().items() if v is not None}
    if updates:
        await db.students.update_one({"id": student_id}, {"$set": updates})
    doc = await db.students.find_one({"id": student_id})
    if not doc:
        raise HTTPException(status_code=404, detail="غير موجود")
    return clean(doc)


@api.delete("/students/{student_id}")
async def delete_student(student_id: str, admin: dict = Depends(require_admin)):
    await db.students.delete_one({"id": student_id})
    await db.grades.delete_many({"student_id": student_id})
    return {"ok": True}


@api.post("/students/import-excel")
async def import_students_excel(
    file: UploadFile = File(...),
    section_id: Optional[str] = Form(None),
    user: dict = Depends(current_user),
):
    """Import students from Excel.

    Expected columns (case-insensitive, Arabic or English):
    - Column A: student name (required)
    - Column B: student number (optional)
    - Column C: grade level / مرحلة (optional)
    - Column D: section name / الشعبة (optional — if given and no section_id form param, auto-map)
    """
    content = await file.read()
    try:
        wb = openpyxl.load_workbook(io.BytesIO(content), read_only=True, data_only=True)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"ملف Excel غير صالح: {exc}")
    ws = wb.active

    # Build section name -> id lookup for column D fallback
    all_sections = await db.sections.find().to_list(500)
    section_by_name = {s["name"]: s["id"] for s in all_sections}

    imported = 0
    for row in ws.iter_rows(min_row=1, values_only=True):
        if not row:
            continue
        name = row[0]
        if name is None or not str(name).strip():
            continue
        name = str(name).strip()
        if name in ("الاسم", "اسم الطالب", "Name", "Student Name"):
            continue
        number = str(row[1]).strip() if len(row) > 1 and row[1] is not None else None
        grade_level = str(row[2]).strip() if len(row) > 2 and row[2] is not None else None
        row_section = None
        if len(row) > 3 and row[3] is not None:
            row_section = section_by_name.get(str(row[3]).strip())
        target_section = row_section or section_id
        await db.students.insert_one({
            "id": new_id(),
            "full_name": name,
            "student_number": number,
            "grade_level": grade_level,
            "section_id": target_section,
            "created_at": now_iso(),
        })
        imported += 1
    return {"imported": imported}


# ------------------------------------------------------------------ GRADES
@api.get("/grades")
async def list_grades(
    student_id: Optional[str] = None,
    subject_id: Optional[str] = None,
    section_id: Optional[str] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    user: dict = Depends(current_user),
):
    q: dict = {}
    if student_id:
        q["student_id"] = student_id
    if subject_id:
        q["subject_id"] = subject_id
    if section_id:
        q["section_id"] = section_id
    if date_from or date_to:
        rng: dict = {}
        if date_from:
            rng["$gte"] = date_from
        if date_to:
            rng["$lte"] = date_to
        q["exam_date"] = rng
    if user.get("role") == "teacher":
        # Teachers see grades only for their assigned subjects & sections
        teacher = await db.users.find_one({"id": user["id"]})
        allowed_subjects = (teacher or {}).get("subject_ids") or []
        allowed_sections = await _teacher_section_ids(user) or []
        # If a filter is already applied, intersect it; otherwise scope to allowed
        if "subject_id" in q:
            if q["subject_id"] not in allowed_subjects:
                return []
        else:
            q["subject_id"] = {"$in": allowed_subjects}
        if "section_id" in q:
            if q["section_id"] not in allowed_sections:
                return []
        else:
            q["section_id"] = {"$in": allowed_sections}
    docs = await db.grades.find(q).sort("exam_date", -1).to_list(5000)
    return clean_list(docs)


@api.post("/grades")
async def create_grade(body: GradeIn, user: dict = Depends(current_user)):
    if body.grade_type not in ("daily", "monthly", "exam", "category"):
        raise HTTPException(status_code=400, detail="نوع درجة غير معروف")
    # Only the subject's teacher (or admin) can enter grades for that subject
    if user.get("role") == "teacher":
        teacher = await db.users.find_one({"id": user["id"]})
        if body.subject_id not in (teacher.get("subject_ids") or []):
            raise HTTPException(status_code=403, detail="لست مدرس هذه المادة")
    doc = {
        "id": new_id(),
        "student_id": body.student_id,
        "subject_id": body.subject_id,
        "section_id": body.section_id,
        "grade_type": body.grade_type,
        "score": body.score,
        "exam_date": body.exam_date,
        "note": body.note,
        "category_id": body.category_id,
        "teacher_id": user["id"],
        "created_at": now_iso(),
    }
    await db.grades.insert_one(doc)
    return clean(doc)


@api.patch("/grades/{grade_id}")
async def update_grade(grade_id: str, body: GradeUpdate, user: dict = Depends(current_user)):
    grade = await db.grades.find_one({"id": grade_id})
    if not grade:
        raise HTTPException(status_code=404, detail="غير موجود")
    if user.get("role") == "teacher":
        teacher = await db.users.find_one({"id": user["id"]})
        if grade.get("subject_id") not in (teacher.get("subject_ids") or []):
            raise HTTPException(status_code=403, detail="لست مدرس هذه المادة")
    updates = {k: v for k, v in body.model_dump().items() if v is not None}
    if updates:
        await db.grades.update_one({"id": grade_id}, {"$set": updates})
    doc = await db.grades.find_one({"id": grade_id})
    return clean(doc)


@api.delete("/grades/{grade_id}")
async def delete_grade(grade_id: str, user: dict = Depends(current_user)):
    grade = await db.grades.find_one({"id": grade_id})
    if not grade:
        return {"ok": True}
    if user.get("role") == "teacher":
        teacher = await db.users.find_one({"id": user["id"]})
        if grade.get("subject_id") not in (teacher.get("subject_ids") or []):
            raise HTTPException(status_code=403, detail="لست مدرس هذه المادة")
    await db.grades.delete_one({"id": grade_id})
    return {"ok": True}


# ------------------------------------------------------------------ FORMULAS
ALLOWED_FORMULA_VARS = {"daily", "monthly", "exam", "max"}


def validate_formula(expr: str, extra_names: Optional[list] = None) -> Optional[str]:
    """Validate a formula uses only allowed variables and +-*/(). Returns error string or None."""
    if not expr or not expr.strip():
        return "المعادلة فارغة"
    if "__" in expr:
        return "المعادلة تحتوي رموز غير مسموحة"
    names = {"daily": 10, "monthly": 10, "exam": 10, "max": 100}
    for n in (extra_names or []):
        if not n or not n.replace("_", "").isalnum():
            continue
        names[n] = 10
    ev = SimpleEval(functions={}, names=names)
    try:
        result = ev.eval(expr)
        float(result)
    except NameNotDefined as e:
        return f"متغير غير معروف: {e}"
    except InvalidExpression as e:
        return f"تعبير غير صالح: {e}"
    except Exception as e:
        return f"خطأ: {e}"
    return None


def evaluate_formula(expr: str, daily: float, monthly: float, exam: float, max_score: float) -> float:
    ev = SimpleEval(
        functions={},
        names={"daily": daily, "monthly": monthly, "exam": exam, "max": max_score},
    )
    try:
        return float(ev.eval(expr))
    except Exception:
        return 0.0


@api.get("/formulas")
async def list_formulas(user: dict = Depends(current_user)):
    q: dict = {}
    if user.get("role") == "teacher":
        q["teacher_id"] = user["id"]
    docs = await db.formulas.find(q).to_list(500)
    return clean_list(docs)


@api.post("/formulas/validate")
async def formula_validate(body: dict, user: dict = Depends(current_user)):
    err = validate_formula(body.get("formula", ""), body.get("extra_names") or [])
    return {"valid": err is None, "error": err}


@api.post("/formulas")
async def upsert_formula(body: FormulaIn, user: dict = Depends(current_user)):
    if user.get("role") == "teacher" and body.teacher_id != user["id"]:
        raise HTTPException(status_code=403, detail="لا يمكن ضبط معادلة لمدرس آخر")
    # Load category names for this teacher+subject so category variables validate
    cat_docs = await db.grade_categories.find({
        "teacher_id": body.teacher_id, "subject_id": body.subject_id
    }).sort("order", 1).to_list(200)
    extra_names = [f"c{i+1}" for i in range(len(cat_docs))]
    err = validate_formula(body.formula, extra_names)
    if err:
        raise HTTPException(status_code=400, detail=err)
    existing = await db.formulas.find_one({"teacher_id": body.teacher_id, "subject_id": body.subject_id})
    doc = {
        "teacher_id": body.teacher_id,
        "subject_id": body.subject_id,
        "formula": body.formula,
        "max_score": body.max_score,
        "thresholds": body.thresholds or {"excellent": 90, "good": 75, "medium": 60, "weak": 50},
        "updated_at": now_iso(),
    }
    if existing:
        await db.formulas.update_one({"id": existing["id"]}, {"$set": doc})
        doc["id"] = existing["id"]
    else:
        doc["id"] = new_id()
        doc["created_at"] = now_iso()
        await db.formulas.insert_one(doc)
    return clean(dict(doc))


# ------------------------------------------------------------------ EXAM QUESTIONS
@api.get("/exam-questions")
async def list_exam_questions(user: dict = Depends(current_user)):
    q: dict = {}
    if user.get("role") == "teacher":
        q["teacher_id"] = user["id"]
    docs = await db.exam_questions.find(q, {"file_data": 0}).sort("created_at", -1).to_list(500)
    return clean_list(docs)


@api.post("/exam-questions")
async def upload_exam_question(
    file: UploadFile = File(...),
    subject_id: str = Form(...),
    title: str = Form(...),
    user: dict = Depends(current_user),
):
    content = await file.read()
    import base64
    doc = {
        "id": new_id(),
        "teacher_id": user["id"],
        "subject_id": subject_id,
        "title": title,
        "filename": file.filename,
        "content_type": file.content_type or "application/octet-stream",
        "file_data": base64.b64encode(content).decode("ascii"),
        "size": len(content),
        "created_at": now_iso(),
    }
    await db.exam_questions.insert_one(doc)
    return clean({k: v for k, v in doc.items() if k != "file_data"})


@api.get("/exam-questions/{qid}/download")
async def download_exam_question(qid: str, user: dict = Depends(current_user)):
    doc = await db.exam_questions.find_one({"id": qid})
    if not doc:
        raise HTTPException(status_code=404, detail="غير موجود")
    import base64
    data = base64.b64decode(doc["file_data"])
    return StreamingResponse(
        io.BytesIO(data),
        media_type=doc.get("content_type", "application/octet-stream"),
        headers={"Content-Disposition": f'attachment; filename="{doc["filename"]}"'},
    )


@api.delete("/exam-questions/{qid}")
async def delete_exam_question(qid: str, user: dict = Depends(current_user)):
    await db.exam_questions.delete_one({"id": qid})
    return {"ok": True}


# ------------------------------------------------------------------ REPORTS / CUSTOM
@api.post("/reports/custom")
async def custom_report(body: CustomReportIn, user: dict = Depends(current_user)):
    q: dict = {}
    if body.section_ids:
        q["section_id"] = {"$in": body.section_ids}
    if body.subject_ids:
        q["subject_id"] = {"$in": body.subject_ids}
    if body.grade_types:
        q["grade_type"] = {"$in": body.grade_types}
    if body.teacher_ids:
        q["teacher_id"] = {"$in": body.teacher_ids}
    if body.date_from or body.date_to:
        rng: dict = {}
        if body.date_from:
            rng["$gte"] = body.date_from
        if body.date_to:
            rng["$lte"] = body.date_to
        q["exam_date"] = rng

    if user.get("role") == "teacher":
        teacher = await db.users.find_one({"id": user["id"]})
        allowed_subjects = (teacher or {}).get("subject_ids") or []
        allowed_sections = await _teacher_section_ids(user) or []
        if "subject_id" in q:
            q["subject_id"] = {"$in": [s for s in body.subject_ids if s in allowed_subjects]}
        else:
            q["subject_id"] = {"$in": allowed_subjects}
        if "section_id" in q:
            q["section_id"] = {"$in": [s for s in body.section_ids if s in allowed_sections]}
        else:
            q["section_id"] = {"$in": allowed_sections}

    grades = clean_list(await db.grades.find(q).sort("exam_date", -1).to_list(10000))
    # Attach category info
    cat_ids = list({g.get("category_id") for g in grades if g.get("category_id")})
    categories = clean_list(await db.grade_categories.find({"id": {"$in": cat_ids}}).to_list(500)) if cat_ids else []
    return {"grades": grades, "count": len(grades), "categories": categories}


# ------------------------------------------------------------------ BACKUP
@api.get("/backup/create")
async def backup_create(admin: dict = Depends(require_admin)):
    collections = ["users", "subjects", "sections", "students", "grades", "formulas", "exam_questions", "grade_categories", "lessons", "schedule"]
    dump: Dict[str, Any] = {"version": 1, "created_at": now_iso(), "data": {}}
    for c in collections:
        docs = await db[c].find().to_list(50000)
        for d in docs:
            d.pop("_id", None)
        dump["data"][c] = docs
    payload = json.dumps(dump, ensure_ascii=False, indent=2).encode("utf-8")
    return StreamingResponse(
        io.BytesIO(payload),
        media_type="application/json",
        headers={"Content-Disposition": f'attachment; filename="grade-report-backup-{datetime.now().strftime("%Y%m%d-%H%M%S")}.json"'},
    )


@api.post("/backup/restore")
async def backup_restore(file: UploadFile = File(...), admin: dict = Depends(require_admin)):
    content = await file.read()
    try:
        dump = json.loads(content.decode("utf-8"))
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"ملف النسخة الاحتياطية غير صالح: {exc}")
    data = dump.get("data", {})
    counts: Dict[str, int] = {}
    for c, docs in data.items():
        if c not in {"users", "subjects", "sections", "students", "grades", "formulas", "exam_questions", "grade_categories", "lessons", "schedule"}:
            continue
        # preserve admin
        if c == "users":
            await db.users.delete_many({"role": {"$ne": "admin"}})
            docs = [d for d in docs if d.get("role") != "admin"]
        else:
            await db[c].delete_many({})
        if docs:
            await db[c].insert_many(docs)
        counts[c] = len(docs)
    return {"restored": counts}


# ------------------------------------------------------------------ EXPORT DB
@api.get("/export/sqlite")
async def export_sqlite(admin: dict = Depends(require_admin)):
    tmp = tempfile.NamedTemporaryFile(suffix=".sqlite", delete=False)
    tmp.close()
    conn = sqlite3.connect(tmp.name)
    cur = conn.cursor()
    schemas = {
        "users": "id TEXT, username TEXT, full_name TEXT, role TEXT, created_at TEXT",
        "subjects": "id TEXT, name TEXT, max_score REAL, color_thresholds TEXT, created_at TEXT",
        "sections": "id TEXT, name TEXT, grade_level TEXT, teacher_ids TEXT, created_at TEXT",
        "students": "id TEXT, full_name TEXT, section_id TEXT, student_number TEXT, created_at TEXT",
        "grades": "id TEXT, student_id TEXT, subject_id TEXT, section_id TEXT, grade_type TEXT, score REAL, exam_date TEXT, note TEXT, teacher_id TEXT, created_at TEXT",
        "formulas": "id TEXT, teacher_id TEXT, subject_id TEXT, formula TEXT, max_score REAL, thresholds TEXT, created_at TEXT",
    }
    for tbl, cols in schemas.items():
        cur.execute(f"CREATE TABLE {tbl} ({cols})")
        col_names = [c.split()[0] for c in cols.split(",")]
        docs = await db[tbl].find().to_list(50000)
        for d in docs:
            row = []
            for col in col_names:
                v = d.get(col)
                if isinstance(v, (list, dict)):
                    v = json.dumps(v, ensure_ascii=False)
                row.append(v)
            placeholders = ",".join(["?"] * len(col_names))
            cur.execute(f"INSERT INTO {tbl} ({','.join(col_names)}) VALUES ({placeholders})", row)
    conn.commit()
    conn.close()
    with open(tmp.name, "rb") as f:
        data = f.read()
    os.unlink(tmp.name)
    return StreamingResponse(
        io.BytesIO(data),
        media_type="application/x-sqlite3",
        headers={"Content-Disposition": f'attachment; filename="grade-report-{datetime.now().strftime("%Y%m%d")}.sqlite"'},
    )


@api.get("/export/access")
async def export_access(admin: dict = Depends(require_admin)):
    """Return a ZIP of CSV files (Access-compatible import format)."""
    buf = io.BytesIO()
    tables = ["users", "subjects", "sections", "students", "grades", "formulas"]
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
        for tbl in tables:
            docs = await db[tbl].find().to_list(50000)
            for d in docs:
                d.pop("_id", None)
                d.pop("password_hash", None)
            if not docs:
                zf.writestr(f"{tbl}.csv", "")
                continue
            keys = sorted({k for d in docs for k in d.keys()})
            csv_buf = io.StringIO()
            writer = csv.DictWriter(csv_buf, fieldnames=keys)
            writer.writeheader()
            for d in docs:
                row = {k: (json.dumps(v, ensure_ascii=False) if isinstance(v, (list, dict)) else v) for k, v in d.items()}
                writer.writerow(row)
            zf.writestr(f"{tbl}.csv", csv_buf.getvalue())
        zf.writestr("README.txt", "استيراد إلى Microsoft Access:\nFile > External Data > New Data Source > From File > Text File\nاختر كل ملف CSV.\n")
    buf.seek(0)
    return StreamingResponse(
        buf,
        media_type="application/zip",
        headers={"Content-Disposition": f'attachment; filename="grade-report-access-{datetime.now().strftime("%Y%m%d")}.zip"'},
    )


# ------------------------------------------------------------------ GRADE CATEGORIES
class CategoryIn(BaseModel):
    subject_id: str
    name: str
    weight: float = 0
    max_score: Optional[float] = None
    teacher_id: Optional[str] = None
    order: int = 0


@api.get("/grade-categories")
async def list_categories(subject_id: Optional[str] = None, teacher_id: Optional[str] = None, user: dict = Depends(current_user)):
    q: dict = {}
    if subject_id:
        q["subject_id"] = subject_id
    if user.get("role") == "teacher":
        q["teacher_id"] = user["id"]
    elif teacher_id:
        q["teacher_id"] = teacher_id
    docs = await db.grade_categories.find(q).sort("order", 1).to_list(500)
    return clean_list(docs)


@api.post("/grade-categories")
async def create_category(body: CategoryIn, user: dict = Depends(current_user)):
    teacher_id = body.teacher_id or user["id"]
    if user.get("role") == "teacher" and teacher_id != user["id"]:
        raise HTTPException(status_code=403, detail="لا يمكنك إضافة تصنيف لمدرس آخر")
    doc = {
        "id": new_id(),
        "teacher_id": teacher_id,
        "subject_id": body.subject_id,
        "name": body.name,
        "weight": body.weight,
        "max_score": body.max_score,
        "order": body.order,
        "created_at": now_iso(),
    }
    await db.grade_categories.insert_one(doc)
    return clean(doc)


@api.patch("/grade-categories/{cid}")
async def update_category(cid: str, body: CategoryIn, user: dict = Depends(current_user)):
    existing = await db.grade_categories.find_one({"id": cid})
    if not existing:
        raise HTTPException(status_code=404, detail="غير موجود")
    if user.get("role") == "teacher" and existing.get("teacher_id") != user["id"]:
        raise HTTPException(status_code=403, detail="لا يمكن التعديل")
    updates = body.model_dump(exclude_none=True)
    if updates:
        await db.grade_categories.update_one({"id": cid}, {"$set": updates})
    doc = await db.grade_categories.find_one({"id": cid})
    return clean(doc)


@api.delete("/grade-categories/{cid}")
async def delete_category(cid: str, user: dict = Depends(current_user)):
    existing = await db.grade_categories.find_one({"id": cid})
    if not existing:
        return {"ok": True}
    if user.get("role") == "teacher" and existing.get("teacher_id") != user["id"]:
        raise HTTPException(status_code=403, detail="لا يمكن الحذف")
    await db.grade_categories.delete_one({"id": cid})
    return {"ok": True}


# ------------------------------------------------------------------ LESSON LINKS
class LessonIn(BaseModel):
    title: str
    url: str
    description: Optional[str] = None
    subject_id: Optional[str] = None


@api.get("/lessons")
async def list_lessons(teacher_id: Optional[str] = None, user: dict = Depends(current_user)):
    q: dict = {}
    if user.get("role") == "teacher":
        q["teacher_id"] = user["id"]
    elif teacher_id:
        q["teacher_id"] = teacher_id
    docs = await db.lessons.find(q).sort("created_at", -1).to_list(500)
    return clean_list(docs)


@api.post("/lessons")
async def create_lesson(body: LessonIn, user: dict = Depends(current_user)):
    doc = {
        "id": new_id(),
        "teacher_id": user["id"],
        "title": body.title,
        "url": body.url,
        "description": body.description,
        "subject_id": body.subject_id,
        "created_at": now_iso(),
    }
    await db.lessons.insert_one(doc)
    return clean(doc)


@api.patch("/lessons/{lid}")
async def update_lesson(lid: str, body: LessonIn, user: dict = Depends(current_user)):
    existing = await db.lessons.find_one({"id": lid})
    if not existing:
        raise HTTPException(status_code=404, detail="غير موجود")
    if user.get("role") == "teacher" and existing.get("teacher_id") != user["id"]:
        raise HTTPException(status_code=403, detail="لا يمكن التعديل")
    await db.lessons.update_one({"id": lid}, {"$set": body.model_dump(exclude_none=True)})
    doc = await db.lessons.find_one({"id": lid})
    return clean(doc)


@api.delete("/lessons/{lid}")
async def delete_lesson(lid: str, user: dict = Depends(current_user)):
    existing = await db.lessons.find_one({"id": lid})
    if not existing:
        return {"ok": True}
    if user.get("role") == "teacher" and existing.get("teacher_id") != user["id"]:
        raise HTTPException(status_code=403, detail="لا يمكن الحذف")
    await db.lessons.delete_one({"id": lid})
    return {"ok": True}


# ------------------------------------------------------------------ SCHEDULE
class ScheduleIn(BaseModel):
    teacher_id: str
    day: int  # 0=Sat, 1=Sun, ..., 6=Fri
    period: int  # 1..8
    subject_id: Optional[str] = None
    section_id: Optional[str] = None
    start_time: Optional[str] = None
    end_time: Optional[str] = None
    room: Optional[str] = None
    note: Optional[str] = None


@api.get("/schedule")
async def list_schedule(teacher_id: Optional[str] = None, user: dict = Depends(current_user)):
    q: dict = {}
    if user.get("role") == "teacher":
        q["teacher_id"] = user["id"]
    elif teacher_id:
        q["teacher_id"] = teacher_id
    docs = await db.schedule.find(q).to_list(500)
    return clean_list(docs)


@api.post("/schedule")
async def create_schedule(body: ScheduleIn, admin: dict = Depends(require_admin)):
    # Upsert by (teacher_id, day, period)
    filt = {"teacher_id": body.teacher_id, "day": body.day, "period": body.period}
    existing = await db.schedule.find_one(filt)
    payload = body.model_dump()
    payload["updated_at"] = now_iso()
    if existing:
        await db.schedule.update_one({"id": existing["id"]}, {"$set": payload})
        payload["id"] = existing["id"]
    else:
        payload["id"] = new_id()
        payload["created_at"] = now_iso()
        await db.schedule.insert_one(payload)
    return clean(dict(payload))


@api.delete("/schedule/{sid}")
async def delete_schedule(sid: str, admin: dict = Depends(require_admin)):
    await db.schedule.delete_one({"id": sid})
    return {"ok": True}


# ------------------------------------------------------------------ BULK IMPORT
def _parse_excel_rows(content: bytes) -> List[List[Any]]:
    wb = openpyxl.load_workbook(io.BytesIO(content), read_only=True, data_only=True)
    ws = wb.active
    rows = []
    for row in ws.iter_rows(min_row=1, values_only=True):
        if not row:
            continue
        rows.append([("" if v is None else str(v).strip()) for v in row])
    return rows


@api.post("/import/subjects")
async def import_subjects_excel(file: UploadFile = File(...), admin: dict = Depends(require_admin)):
    """Excel columns: name (A), max_score (B, optional)."""
    rows = _parse_excel_rows(await file.read())
    imported = 0
    for row in rows:
        name = row[0]
        if not name or name in ("الاسم", "المادة", "Subject", "Name"):
            continue
        try:
            max_score = float(row[1]) if len(row) > 1 and row[1] else 100
        except ValueError:
            max_score = 100
        await db.subjects.insert_one({
            "id": new_id(),
            "name": name,
            "max_score": max_score,
            "color_thresholds": {"excellent": 90, "good": 75, "medium": 60, "weak": 50},
            "created_at": now_iso(),
        })
        imported += 1
    return {"imported": imported}


@api.post("/import/sections")
async def import_sections_excel(file: UploadFile = File(...), admin: dict = Depends(require_admin)):
    """Excel columns: name (A), grade_level (B, optional)."""
    rows = _parse_excel_rows(await file.read())
    imported = 0
    for row in rows:
        name = row[0]
        if not name or name in ("الاسم", "الشعبة", "Section", "Name"):
            continue
        grade_level = row[1] if len(row) > 1 else ""
        await db.sections.insert_one({
            "id": new_id(),
            "name": name,
            "grade_level": grade_level,
            "teacher_ids": [],
            "created_at": now_iso(),
        })
        imported += 1
    return {"imported": imported}


@api.post("/import/teachers")
async def import_teachers_excel(file: UploadFile = File(...), admin: dict = Depends(require_admin)):
    """Excel columns: full_name (A), username (B), password (C), subject_names (D — pipe-separated),
    section_names (E — pipe-separated, optional). Teachers get linked to matching sections automatically.
    """
    rows = _parse_excel_rows(await file.read())
    subjects = await db.subjects.find().to_list(500)
    subj_by_name = {s["name"]: s["id"] for s in subjects}
    sections = await db.sections.find().to_list(500)
    sec_by_name = {s["name"]: s["id"] for s in sections}
    imported, skipped, unmatched_subjects, unmatched_sections = 0, 0, set(), set()
    for row in rows:
        full_name = row[0]
        username = row[1] if len(row) > 1 else ""
        password = row[2] if len(row) > 2 else "123456"
        subj_field = row[3] if len(row) > 3 else ""
        sec_field = row[4] if len(row) > 4 else ""
        if not full_name or full_name in ("الاسم", "الاسم الكامل", "Name", "Full Name"):
            continue
        if not username:
            skipped += 1
            continue
        if await db.users.find_one({"username": username}):
            skipped += 1
            continue
        # Resolve subject ids
        subject_ids = []
        for s in subj_field.split("|"):
            s = s.strip()
            if not s:
                continue
            if s in subj_by_name:
                subject_ids.append(subj_by_name[s])
            else:
                unmatched_subjects.add(s)
        # Create teacher
        tid = new_id()
        await db.users.insert_one({
            "id": tid,
            "username": username,
            "password_hash": hash_password(password),
            "full_name": full_name,
            "role": "teacher",
            "subject_ids": subject_ids,
            "created_at": now_iso(),
        })
        # Link to sections (add tid to teacher_ids of each matched section)
        for s in sec_field.split("|"):
            s = s.strip()
            if not s:
                continue
            if s in sec_by_name:
                await db.sections.update_one({"id": sec_by_name[s]}, {"$addToSet": {"teacher_ids": tid}})
            else:
                unmatched_sections.add(s)
        imported += 1
    return {
        "imported": imported,
        "skipped": skipped,
        "unmatched_subjects": sorted(unmatched_subjects),
        "unmatched_sections": sorted(unmatched_sections),
    }


# ------------------------------------------------------------------ SETTINGS
import re

_HEX_RE = re.compile(r"^#[0-9A-Fa-f]{6}$")


class SettingsIn(BaseModel):
    school_name: Optional[str] = None
    subtitle: Optional[str] = None
    primary_color: Optional[str] = None  # HEX #RRGGBB
    logo_letter: Optional[str] = None
    footer_note: Optional[str] = None


@api.get("/settings")
async def get_settings(user: dict = Depends(current_user)):
    doc = await db.settings.find_one({"key": "app"}) or {"key": "app"}
    doc.pop("_id", None)
    # Defaults
    return {
        "school_name": doc.get("school_name") or "متوسطة كريمة أل البيت",
        "subtitle": doc.get("subtitle") or "سجل الدرجات والمتابعة",
        "primary_color": doc.get("primary_color") or "#35704E",
        "logo_letter": doc.get("logo_letter") or "ك",
        "footer_note": doc.get("footer_note") or "تطوير المهندس معاد كاظم",
    }


@api.put("/settings")
async def put_settings(body: SettingsIn, admin: dict = Depends(require_admin)):
    updates = body.model_dump(exclude_none=True)
    if "primary_color" in updates and not _HEX_RE.match(updates["primary_color"]):
        raise HTTPException(status_code=400, detail="لون غير صالح — استخدم صيغة #RRGGBB")
    updates["updated_at"] = now_iso()
    await db.settings.update_one({"key": "app"}, {"$set": updates}, upsert=True)
    return await get_settings(admin)


# ------------------------------------------------------------------ SNAPSHOTS
class SnapshotIn(BaseModel):
    name: str


@api.get("/snapshots")
async def list_snapshots(admin: dict = Depends(require_admin)):
    docs = await db.snapshots.find({}, {"data": 0}).sort("created_at", -1).to_list(200)
    return clean_list(docs)


@api.post("/snapshots")
async def create_snapshot(body: SnapshotIn, admin: dict = Depends(require_admin)):
    """Snapshot: freeze current state under a name (e.g., 'دفعة 2026')."""
    collections = ["users", "subjects", "sections", "students", "grades", "formulas", "grade_categories", "exam_questions", "lessons", "schedule"]
    data: Dict[str, Any] = {}
    counts: Dict[str, int] = {}
    for c in collections:
        docs = await db[c].find().to_list(50000)
        for d in docs:
            d.pop("_id", None)
        data[c] = docs
        counts[c] = len(docs)
    snap = {
        "id": new_id(),
        "name": body.name,
        "created_at": now_iso(),
        "counts": counts,
        "data": data,
    }
    await db.snapshots.insert_one(snap)
    return {"id": snap["id"], "name": snap["name"], "counts": counts, "created_at": snap["created_at"]}


@api.get("/snapshots/{sid}")
async def get_snapshot(sid: str, admin: dict = Depends(require_admin)):
    doc = await db.snapshots.find_one({"id": sid})
    if not doc:
        raise HTTPException(status_code=404, detail="غير موجود")
    doc.pop("_id", None)
    return doc


@api.get("/snapshots/{sid}/search")
async def search_snapshot(sid: str, q: str = "", admin: dict = Depends(require_admin)):
    """Search students by name/number in a snapshot and return their grades enriched with subject/section names."""
    doc = await db.snapshots.find_one({"id": sid})
    if not doc:
        raise HTTPException(status_code=404, detail="غير موجود")
    data = doc.get("data", {}) or {}
    students = data.get("students", []) or []
    subjects = data.get("subjects", []) or []
    sections = data.get("sections", []) or []
    grades = data.get("grades", []) or []
    categories = data.get("grade_categories", []) or []

    ql = (q or "").strip().lower()
    if ql:
        def match(s):
            name = (s.get("full_name") or "").lower()
            num = (s.get("student_number") or "").lower()
            return ql in name or ql in num
        matched = [s for s in students if match(s)]
    else:
        matched = students[:200]  # cap

    # Build lookup maps
    sub_map = {s["id"]: s for s in subjects}
    sec_map = {s["id"]: s for s in sections}
    cat_map = {c["id"]: c for c in categories}

    results = []
    for st in matched:
        st_grades = [g for g in grades if g.get("student_id") == st["id"]]
        enriched = []
        for g in st_grades:
            sub = sub_map.get(g.get("subject_id"), {})
            sec = sec_map.get(g.get("section_id"), {})
            cat = cat_map.get(g.get("category_id"), {}) if g.get("category_id") else {}
            enriched.append({
                "id": g.get("id"),
                "subject": sub.get("name", "—"),
                "section": sec.get("name") or sec.get("grade_level") or "—",
                "grade_type": g.get("grade_type"),
                "category": cat.get("name") if cat else None,
                "score": g.get("score"),
                "exam_date": g.get("exam_date"),
                "note": g.get("note") or "",
            })
        results.append({
            "student": {
                "id": st.get("id"),
                "full_name": st.get("full_name"),
                "student_number": st.get("student_number"),
                "section": (sec_map.get(st.get("section_id"), {}).get("name")
                            or sec_map.get(st.get("section_id"), {}).get("grade_level")
                            or "—"),
            },
            "grades": enriched,
            "grades_count": len(enriched),
        })
    return {"snapshot_name": doc.get("name"), "count": len(results), "results": results}


@api.delete("/snapshots/{sid}")
async def delete_snapshot(sid: str, admin: dict = Depends(require_admin)):
    await db.snapshots.delete_one({"id": sid})
    return {"ok": True}


@api.post("/snapshots/reset-year")
async def reset_new_year(admin: dict = Depends(require_admin)):
    """Reset student-related data for a new academic year.
    Keeps: teachers, subjects, sections (structural), settings.
    Clears: students, grades, exam_questions, lessons, schedule, grade_categories.
    """
    for c in ("students", "grades", "exam_questions", "lessons", "schedule", "grade_categories"):
        await db[c].delete_many({})
    return {"ok": True}


# ------------------------------------------------------------------ CHAT
class ThreadIn(BaseModel):
    name: str
    participant_ids: List[str] = []


class MessageIn(BaseModel):
    text: Optional[str] = None
    thread_id: str


@api.get("/chat/threads")
async def list_threads(user: dict = Depends(current_user)):
    q = {"participant_ids": user["id"]}
    docs = await db.threads.find(q).sort("updated_at", -1).to_list(200)
    return clean_list(docs)


@api.get("/system/db-info")
async def db_info(user: dict = Depends(require_admin)):
    """Returns metadata about the MongoDB database: name, size, path/host, collection sizes."""
    stats = await db.command("dbStats")
    collections = await db.list_collection_names()
    col_stats = []
    for c in collections:
        try:
            cs = await db.command({"collStats": c})
            col_stats.append({
                "name": c,
                "count": cs.get("count", 0),
                "size_bytes": cs.get("size", 0),
                "storage_bytes": cs.get("storageSize", 0),
            })
        except Exception:
            pass
    col_stats.sort(key=lambda x: x["size_bytes"], reverse=True)
    from urllib.parse import urlparse
    parsed = urlparse(mongo_url)
    host = f"{parsed.hostname}:{parsed.port or 27017}" if parsed.hostname else mongo_url
    return {
        "db_name": DB_NAME,
        "host": host,
        "size_bytes": stats.get("dataSize", 0),
        "storage_bytes": stats.get("storageSize", 0),
        "index_bytes": stats.get("indexSize", 0),
        "collections_count": stats.get("collections", len(collections)),
        "objects_count": stats.get("objects", 0),
        "collections": col_stats,
    }


@api.get("/chat/unread")
async def chat_unread(user: dict = Depends(current_user)):
    """Return total unread + per-thread unread counts for the current user."""
    threads = await db.threads.find({"participant_ids": user["id"]}).to_list(500)
    per_thread: dict = {}
    total = 0
    latest_message_at: Optional[str] = None
    for t in threads:
        last_read = (t.get("last_read_by") or {}).get(user["id"]) or "1970-01-01T00:00:00+00:00"
        cnt = await db.messages.count_documents({
            "thread_id": t["id"],
            "sender_id": {"$ne": user["id"]},
            "created_at": {"$gt": last_read},
        })
        if cnt > 0:
            per_thread[t["id"]] = cnt
            total += cnt
        # track newest message across threads for the client to detect new arrivals
        if t.get("updated_at") and (latest_message_at is None or t["updated_at"] > latest_message_at):
            if t.get("last_message"):
                latest_message_at = t["updated_at"]
    return {"total": total, "threads": per_thread, "latest_at": latest_message_at}


@api.post("/chat/threads/{tid}/read")
async def mark_thread_read(tid: str, user: dict = Depends(current_user)):
    thread = await db.threads.find_one({"id": tid})
    if not thread:
        raise HTTPException(status_code=404, detail="المحادثة غير موجودة")
    if user["id"] not in thread.get("participant_ids", []):
        raise HTTPException(status_code=403, detail="لست جزءاً من هذه المحادثة")
    await db.threads.update_one(
        {"id": tid},
        {"$set": {f"last_read_by.{user['id']}": now_iso()}},
    )
    return {"ok": True}


@api.post("/chat/threads")
async def create_thread(body: ThreadIn, user: dict = Depends(current_user)):
    participants = list({user["id"], *body.participant_ids})
    doc = {
        "id": new_id(),
        "name": body.name,
        "participant_ids": participants,
        "created_by": user["id"],
        "created_at": now_iso(),
        "updated_at": now_iso(),
        "last_message": None,
    }
    await db.threads.insert_one(doc)
    return clean(doc)


@api.get("/chat/threads/{tid}/messages")
async def list_messages(tid: str, user: dict = Depends(current_user)):
    thread = await db.threads.find_one({"id": tid})
    if not thread:
        raise HTTPException(status_code=404, detail="المحادثة غير موجودة")
    if user["id"] not in thread.get("participant_ids", []):
        raise HTTPException(status_code=403, detail="لست جزءاً من هذه المحادثة")
    docs = await db.messages.find({"thread_id": tid}, {"file_data": 0}).sort("created_at", 1).to_list(500)
    return clean_list(docs)


@api.post("/chat/messages")
async def send_message(body: MessageIn, user: dict = Depends(current_user)):
    thread = await db.threads.find_one({"id": body.thread_id})
    if not thread:
        raise HTTPException(status_code=404, detail="المحادثة غير موجودة")
    if user["id"] not in thread.get("participant_ids", []):
        raise HTTPException(status_code=403, detail="لست جزءاً من هذه المحادثة")
    if not body.text:
        raise HTTPException(status_code=400, detail="النص فارغ")
    doc = {
        "id": new_id(),
        "thread_id": body.thread_id,
        "sender_id": user["id"],
        "sender_name": user.get("full_name") or user.get("username"),
        "text": body.text,
        "created_at": now_iso(),
    }
    await db.messages.insert_one(doc)
    await db.threads.update_one(
        {"id": body.thread_id},
        {"$set": {"updated_at": doc["created_at"], "last_message": body.text[:80]}},
    )
    return clean(doc)


@api.post("/chat/attachments")
async def send_attachment(
    thread_id: str = Form(...),
    text: Optional[str] = Form(None),
    file: UploadFile = File(...),
    user: dict = Depends(current_user),
):
    thread = await db.threads.find_one({"id": thread_id})
    if not thread:
        raise HTTPException(status_code=404, detail="المحادثة غير موجودة")
    if user["id"] not in thread.get("participant_ids", []):
        raise HTTPException(status_code=403, detail="لست جزءاً من هذه المحادثة")
    import base64
    content = await file.read()
    if len(content) > 10 * 1024 * 1024:  # 10 MB limit
        raise HTTPException(status_code=400, detail="حجم الملف كبير جداً (الحد الأقصى 10 ميغابايت)")
    doc = {
        "id": new_id(),
        "thread_id": thread_id,
        "sender_id": user["id"],
        "sender_name": user.get("full_name") or user.get("username"),
        "text": text or "",
        "filename": file.filename,
        "content_type": file.content_type or "application/octet-stream",
        "size": len(content),
        "file_data": base64.b64encode(content).decode("ascii"),
        "created_at": now_iso(),
    }
    await db.messages.insert_one(doc)
    await db.threads.update_one(
        {"id": thread_id},
        {"$set": {"updated_at": doc["created_at"], "last_message": f"📎 {file.filename}"}},
    )
    out = {k: v for k, v in doc.items() if k != "file_data"}
    return clean(out)


@api.get("/chat/messages/{mid}/download")
async def download_message_attachment(mid: str, user: dict = Depends(current_user)):
    msg = await db.messages.find_one({"id": mid})
    if not msg or not msg.get("file_data"):
        raise HTTPException(status_code=404, detail="غير موجود")
    thread = await db.threads.find_one({"id": msg["thread_id"]})
    if not thread or user["id"] not in thread.get("participant_ids", []):
        raise HTTPException(status_code=403, detail="ممنوع")
    import base64
    data = base64.b64decode(msg["file_data"])
    return StreamingResponse(
        io.BytesIO(data),
        media_type=msg.get("content_type", "application/octet-stream"),
        headers={"Content-Disposition": f'attachment; filename="{msg["filename"]}"'},
    )


# ------------------------------------------------------------------ HEALTH
@api.get("/")
async def root():
    return {"app": "Grade Report", "school": "متوسطة كريمة أل البيت", "developer": "المهندس معاد كاظم"}


# ------------------------------------------------------------------ MOUNT
app.include_router(api)
app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get("CORS_ORIGINS", "*").split(","),
    allow_methods=["*"],
    allow_headers=["*"],
)
