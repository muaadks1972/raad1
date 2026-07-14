import os
from datetime import datetime
from uuid import uuid4
from flask import Blueprint, render_template, request, redirect, url_for, flash, g, current_app, send_from_directory
from werkzeug.utils import secure_filename
from app.extensions import db
from app.models import Complaint, ComplaintAttachment, Employee
from app.auth.routes import login_required, permission_required

complaints_bp = Blueprint('complaints', __name__)


def parse_date(value, field='التاريخ'):
    value = (value or '').strip()
    for fmt in ('%d/%m/%Y', '%Y-%m-%d'):
        try:
            return datetime.strptime(value, fmt).date()
        except Exception:
            pass
    flash(f'{field} غير صحيح. الصيغة المطلوبة dd/mm/yyyy مثال: 06/07/2026', 'danger')
    return None


def next_complaint_no(complaint_date):
    year = complaint_date.year
    prefix = f'ش-{year}-'
    last = Complaint.query.filter(Complaint.complaint_no.like(prefix+'%')).order_by(Complaint.complaint_no.desc()).first()
    seq = 1
    if last:
        try: seq = int(last.complaint_no.split('-')[-1]) + 1
        except Exception: seq = 1
    while True:
        no = f'{prefix}{seq:04d}'
        if not Complaint.query.filter_by(complaint_no=no).first():
            return no
        seq += 1


def save_pdf(file, complaint):
    if not file or not file.filename:
        return True
    if not file.filename.lower().endswith('.pdf'):
        flash('المرفق يجب أن يكون PDF فقط.', 'danger')
        return False
    filename = secure_filename(file.filename) or 'attachment.pdf'
    stored = f'{complaint.complaint_no}_{uuid4().hex}.pdf'
    folder = current_app.config['UPLOAD_FOLDER']
    os.makedirs(folder, exist_ok=True)
    file.save(os.path.join(folder, stored))
    if complaint.attachment:
        old = os.path.join(folder, complaint.attachment.stored_filename)
        if os.path.exists(old):
            try: os.remove(old)
            except OSError: pass
        complaint.attachment.original_filename = filename
        complaint.attachment.stored_filename = stored
        complaint.attachment.uploaded_by_id = g.user.id
    else:
        complaint.attachment = ComplaintAttachment(original_filename=filename, stored_filename=stored, uploaded_by_id=g.user.id)
    return True


@complaints_bp.route('/')
@login_required
@permission_required('complaints.view')
def index():
    q = request.args.get('q','').strip()
    status = request.args.get('status','all')
    query = Complaint.query.join(Employee)
    if q:
        query = query.filter((Complaint.complaint_no.contains(q)) | (Complaint.title.contains(q)) | (Employee.full_name.contains(q)) | (Employee.employee_no.contains(q)))
    if status in ['منجزة','غير منجزة']:
        query = query.filter(Complaint.status == status)
    complaints = query.order_by(Complaint.id.desc()).all()
    return render_template('complaints/index.html', complaints=complaints, q=q, status=status)


@complaints_bp.route('/create', methods=['GET','POST'])
@login_required
@permission_required('complaints.create')
def create():
    employees = Employee.query.filter_by(is_active=True).order_by(Employee.full_name).all()
    selected_id = request.args.get('employee_id', type=int)
    if request.method == 'POST':
        employee = Employee.query.filter_by(id=request.form.get('employee_id'), is_active=True).first()
        cdate = parse_date(request.form.get('complaint_date',''), 'تاريخ تقديم الشكوى')
        title = request.form.get('title','').strip()
        if not employee:
            flash('يجب اختيار موظف فعال.', 'danger')
        elif not cdate:
            pass
        elif not title:
            flash('عنوان الشكوى مطلوب.', 'danger')
        else:
            complaint = Complaint(employee=employee, complaint_date=cdate, complaint_no=next_complaint_no(cdate), title=title, details=request.form.get('details','').strip(), status='غير منجزة', created_by_id=g.user.id, updated_by_id=g.user.id)
            db.session.add(complaint); db.session.flush()
            if save_pdf(request.files.get('pdf_file'), complaint):
                db.session.commit(); flash(f'تم حفظ الشكوى بالرقم {complaint.complaint_no}.', 'success')
                return redirect(url_for('complaints.details', complaint_id=complaint.id))
            db.session.rollback()
    return render_template('complaints/form.html', complaint=None, employees=employees, selected_id=selected_id)


@complaints_bp.route('/<int:complaint_id>')
@login_required
@permission_required('complaints.view')
def details(complaint_id):
    complaint = Complaint.query.get_or_404(complaint_id)
    return render_template('complaints/details.html', complaint=complaint)


@complaints_bp.route('/<int:complaint_id>/edit', methods=['GET','POST'])
@login_required
@permission_required('complaints.edit')
def edit(complaint_id):
    complaint = Complaint.query.get_or_404(complaint_id)
    employees = Employee.query.filter_by(is_active=True).order_by(Employee.full_name).all()
    if request.method == 'POST':
        cdate = parse_date(request.form.get('complaint_date',''), 'تاريخ تقديم الشكوى')
        title = request.form.get('title','').strip()
        if cdate and title:
            complaint.complaint_date = cdate
            complaint.title = title
            complaint.details = request.form.get('details','').strip()
            complaint.updated_by_id = g.user.id
            new_status = request.form.get('status', complaint.status)
            if new_status == 'منجزة':
                action = request.form.get('action_taken','').strip()
                completion = parse_date(request.form.get('completion_date',''), 'تاريخ الإنجاز')
                if not action or not completion:
                    flash('عند تحويل الشكوى إلى منجزة يجب إدخال الإجراء المتخذ وتاريخ الإنجاز.', 'danger')
                    return render_template('complaints/form.html', complaint=complaint, employees=employees, selected_id=complaint.employee_id)
                complaint.status = 'منجزة'; complaint.action_taken = action; complaint.completion_date = completion; complaint.processing_notes = request.form.get('processing_notes','').strip()
            else:
                complaint.status = 'غير منجزة'; complaint.action_taken = None; complaint.completion_date = None; complaint.processing_notes = None
            if save_pdf(request.files.get('pdf_file'), complaint):
                db.session.commit(); flash('تم تعديل الشكوى.', 'success')
                return redirect(url_for('complaints.details', complaint_id=complaint.id))
            db.session.rollback()
        else:
            flash('تاريخ الشكوى والعنوان مطلوبان.', 'danger')
    return render_template('complaints/form.html', complaint=complaint, employees=employees, selected_id=complaint.employee_id)


@complaints_bp.route('/<int:complaint_id>/delete', methods=['POST'])
@login_required
@permission_required('complaints.delete')
def delete(complaint_id):
    complaint = Complaint.query.get_or_404(complaint_id)
    if complaint.attachment:
        path = os.path.join(current_app.config['UPLOAD_FOLDER'], complaint.attachment.stored_filename)
        if os.path.exists(path):
            try: os.remove(path)
            except OSError: pass
    db.session.delete(complaint); db.session.commit(); flash('تم حذف الشكوى.', 'success')
    return redirect(url_for('complaints.index'))


@complaints_bp.route('/<int:complaint_id>/attachment')
@login_required
@permission_required('complaints.attachments.view')
def view_attachment(complaint_id):
    complaint = Complaint.query.get_or_404(complaint_id)
    if not complaint.attachment:
        flash('لا يوجد مرفق لهذه الشكوى.', 'warning')
        return redirect(url_for('complaints.details', complaint_id=complaint.id))
    return send_from_directory(current_app.config['UPLOAD_FOLDER'], complaint.attachment.stored_filename, mimetype='application/pdf', as_attachment=False)


@complaints_bp.route('/<int:complaint_id>/attachment/delete', methods=['POST'])
@login_required
@permission_required('complaints.attachments.delete')
def delete_attachment(complaint_id):
    complaint = Complaint.query.get_or_404(complaint_id)
    if complaint.attachment:
        path = os.path.join(current_app.config['UPLOAD_FOLDER'], complaint.attachment.stored_filename)
        if os.path.exists(path):
            try: os.remove(path)
            except OSError: pass
        db.session.delete(complaint.attachment); db.session.commit(); flash('تم حذف المرفق.', 'success')
    return redirect(url_for('complaints.details', complaint_id=complaint.id))
