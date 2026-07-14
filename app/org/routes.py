from flask import Blueprint, render_template, request, redirect, url_for, flash
from app.extensions import db
from app.models import OrganizationUnit, Employee
from app.auth.routes import login_required, permission_required

org_bp = Blueprint('org', __name__)


def get_units():
    return OrganizationUnit.query.order_by(OrganizationUnit.level.asc(), OrganizationUnit.name.asc()).all()

@org_bp.route('/')
@login_required
@permission_required('org.view')
def index():
    units = get_units()
    return render_template('org/index.html', units=units)

@org_bp.route('/create', methods=['GET', 'POST'])
@login_required
@permission_required('org.manage')
def create():
    parents = get_units()
    if request.method == 'POST':
        name = request.form.get('name','').strip()
        parent_id = request.form.get('parent_id') or None
        parent = OrganizationUnit.query.get(parent_id) if parent_id else None
        level = (parent.level + 1) if parent else 1
        if not name:
            flash('اسم الجهة مطلوب.', 'danger')
        elif level > 5:
            flash('لا يمكن تجاوز 5 مستويات في الهيكل التنظيمي.', 'danger')
        else:
            unit = OrganizationUnit(name=name, parent=parent, level=level, is_active=bool(request.form.get('is_active')))
            db.session.add(unit); db.session.commit()
            flash('تمت إضافة الجهة التنظيمية.', 'success')
            return redirect(url_for('org.index'))
    return render_template('org/form.html', unit=None, parents=parents)

@org_bp.route('/<int:unit_id>/edit', methods=['GET', 'POST'])
@login_required
@permission_required('org.manage')
def edit(unit_id):
    unit = OrganizationUnit.query.get_or_404(unit_id)
    parents = [u for u in get_units() if u.id != unit.id]
    if request.method == 'POST':
        name = request.form.get('name','').strip()
        parent_id = request.form.get('parent_id') or None
        parent = OrganizationUnit.query.get(parent_id) if parent_id else None
        level = (parent.level + 1) if parent else 1
        if not name:
            flash('اسم الجهة مطلوب.', 'danger')
        elif level > 5:
            flash('لا يمكن تجاوز 5 مستويات.', 'danger')
        elif parent and is_descendant(parent, unit):
            flash('لا يمكن جعل الجهة تابعة لأحد فروعها.', 'danger')
        else:
            unit.name = name; unit.parent = parent; unit.level = level; unit.is_active = bool(request.form.get('is_active'))
            db.session.commit(); refresh_levels(unit)
            flash('تم تعديل الجهة التنظيمية.', 'success')
            return redirect(url_for('org.index'))
    return render_template('org/form.html', unit=unit, parents=parents)

@org_bp.route('/<int:unit_id>/delete', methods=['POST'])
@login_required
@permission_required('org.manage')
def delete(unit_id):
    unit = OrganizationUnit.query.get_or_404(unit_id)
    if unit.children.count() > 0:
        flash('لا يمكن حذف جهة لديها فروع.', 'danger')
    elif Employee.query.filter_by(organization_unit_id=unit.id).count() > 0:
        flash('لا يمكن حذف جهة مرتبطة بموظفين.', 'danger')
    else:
        db.session.delete(unit); db.session.commit(); flash('تم حذف الجهة التنظيمية.', 'success')
    return redirect(url_for('org.index'))


def is_descendant(node, possible_parent):
    while node:
        if node.id == possible_parent.id:
            return True
        node = node.parent
    return False


def refresh_levels(unit):
    for child in unit.children:
        child.level = unit.level + 1
        refresh_levels(child)
    db.session.commit()
