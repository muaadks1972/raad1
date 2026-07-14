from flask import Blueprint, render_template, request, redirect, url_for, session
from app.auth.routes import login_required
from app.models import User, PermissionGroup, Employee, OrganizationUnit, Complaint

main_bp = Blueprint('main', __name__)

@main_bp.route('/')
@login_required
def dashboard():
    stats = {
        'users': User.query.count(),
        'active_users': User.query.filter_by(is_active=True).count(),
        'groups': PermissionGroup.query.count(),
        'employees': Employee.query.count(),
        'active_employees': Employee.query.filter_by(is_active=True).count(),
        'org_units': OrganizationUnit.query.count(),
        'complaints': Complaint.query.count(),
        'completed': Complaint.query.filter_by(status='منجزة').count(),
        'pending': Complaint.query.filter_by(status='غير منجزة').count(),
    }
    return render_template('main/dashboard.html', stats=stats)

@main_bp.route('/theme/<mode>')
@login_required
def set_theme(mode):
    if mode not in ['light', 'dark']:
        mode = 'light'
    session['theme'] = mode
    return redirect(request.referrer or url_for('main.dashboard'))


@main_bp.route('/search')
@login_required
def global_search():
    q = request.args.get('q','').strip()
    results = []
    if q:
        complaints = Complaint.query.join(Employee).filter((Complaint.complaint_no.contains(q)) | (Complaint.title.contains(q)) | (Employee.full_name.contains(q)) | (Employee.employee_no.contains(q))).limit(50).all()
        for c in complaints:
            results.append({'type':'شكوى','title': f'{c.complaint_no} - {c.title}', 'subtitle': c.employee.full_name, 'url': url_for('complaints.details', complaint_id=c.id)})
        employees = Employee.query.filter((Employee.full_name.contains(q)) | (Employee.employee_no.contains(q))).limit(50).all()
        for e in employees:
            results.append({'type':'موظف','title': e.full_name, 'subtitle': e.employee_no or '-', 'url': url_for('employees.details', employee_id=e.id)})
    return render_template('main/search.html', q=q, results=results)
