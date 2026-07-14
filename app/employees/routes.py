from flask import Blueprint, render_template, request, redirect, url_for, flash, g
from app.extensions import db
from app.models import Employee, OrganizationUnit, Complaint
from app.auth.routes import login_required, permission_required

employees_bp = Blueprint('employees', __name__)

def selectable_units():
    return OrganizationUnit.query.filter_by(is_active=True).order_by(OrganizationUnit.level, OrganizationUnit.name).all()

@employees_bp.route('/')
@login_required
@permission_required('employees.view')
def index():
    q = request.args.get('q','').strip()
    status = request.args.get('status','all')
    query = Employee.query
    if q:
        query = query.filter((Employee.full_name.contains(q)) | (Employee.employee_no.contains(q)))
    if status == 'active':
        query = query.filter_by(is_active=True)
    elif status == 'inactive':
        query = query.filter_by(is_active=False)
    employees = query.order_by(Employee.id.desc()).all()
    return render_template('employees/index.html', employees=employees, q=q, status=status)

@employees_bp.route('/create', methods=['GET','POST'])
@login_required
@permission_required('employees.create')
def create():
    units = selectable_units()
    if request.method == 'POST':
        employee = Employee()
        if save_employee(employee):
            db.session.add(employee); db.session.commit()
            flash('تمت إضافة الموظف.', 'success')
            return redirect(url_for('employees.index'))
    return render_template('employees/form.html', employee=None, units=units)

@employees_bp.route('/<int:employee_id>')
@login_required
@permission_required('employees.view')
def details(employee_id):
    employee = Employee.query.get_or_404(employee_id)
    complaints = employee.complaints.order_by(Complaint.id.desc()).all()
    return render_template('employees/details.html', employee=employee, complaints=complaints)

@employees_bp.route('/<int:employee_id>/edit', methods=['GET','POST'])
@login_required
@permission_required('employees.edit')
def edit(employee_id):
    employee = Employee.query.get_or_404(employee_id)
    units = selectable_units()
    if request.method == 'POST':
        if save_employee(employee):
            db.session.commit(); flash('تم تعديل بيانات الموظف.', 'success')
            return redirect(url_for('employees.details', employee_id=employee.id))
    return render_template('employees/form.html', employee=employee, units=units)

@employees_bp.route('/<int:employee_id>/delete', methods=['POST'])
@login_required
@permission_required('employees.delete')
def delete(employee_id):
    employee = Employee.query.get_or_404(employee_id)
    if employee.complaints.count() > 0:
        flash('لا يمكن حذف الموظف لوجود شكاوى مرتبطة به. احذف الشكاوى أولاً حسب الصلاحية.', 'danger')
        return redirect(url_for('employees.details', employee_id=employee.id))
    db.session.delete(employee); db.session.commit()
    flash('تم حذف الموظف.', 'success')
    return redirect(url_for('employees.index'))


def save_employee(employee):
    full_name = request.form.get('full_name','').strip()
    employee_no = request.form.get('employee_no','').strip() or None
    unit_id = request.form.get('organization_unit_id')
    unit = OrganizationUnit.query.get(unit_id) if unit_id else None
    if not full_name:
        flash('الاسم الثلاثي مطلوب.', 'danger'); return False
    if employee_no:
        exists = Employee.query.filter(Employee.employee_no == employee_no, Employee.id != (employee.id or 0)).first()
        if exists:
            flash('الرقم الوظيفي موجود مسبقاً.', 'danger'); return False
    if not unit:
        flash('جهة ملاك الموظف مطلوبة.', 'danger'); return False
    if unit.children.filter_by(is_active=True).count() > 0:
        flash('يجب اختيار آخر فرع متوفر في الهيكل التنظيمي، ولا يمكن اختيار جهة لديها فروع.', 'danger'); return False
    employee.full_name = full_name
    employee.employee_no = employee_no
    employee.phone = request.form.get('phone','').strip()
    employee.email = request.form.get('email','').strip()
    employee.organization_unit = unit
    employee.is_active = bool(request.form.get('is_active'))
    employee.last_modified_by_id = g.user.id if g.user else None
    return True
