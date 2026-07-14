from flask import Blueprint, render_template, request, redirect, url_for, flash
from app.extensions import db
from app.models import Permission, PermissionGroup
from app.auth.routes import login_required, permission_required

permissions_bp = Blueprint('permissions', __name__)

@permissions_bp.route('/')
@login_required
@permission_required('permissions.view')
def index():
    groups = PermissionGroup.query.order_by(PermissionGroup.name).all()
    return render_template('permissions/index.html', groups=groups)

@permissions_bp.route('/<int:group_id>/edit', methods=['GET', 'POST'])
@login_required
@permission_required('permissions.manage')
def edit(group_id):
    group = PermissionGroup.query.get_or_404(group_id)
    if group.name == 'مسؤول النظام':
        flash('مسؤول النظام يمتلك جميع الصلاحيات تلقائياً ولا يحتاج إلى تعديل.', 'warning')
        return redirect(url_for('permissions.index'))
    permissions = Permission.query.order_by(Permission.module, Permission.name).all()
    if request.method == 'POST':
        group.description = request.form.get('description')
        selected = request.form.getlist('permissions')
        group.permissions = Permission.query.filter(Permission.id.in_(selected)).all() if selected else []
        db.session.commit()
        flash('تم تحديث صلاحيات المجموعة.', 'success')
        return redirect(url_for('permissions.index'))
    return render_template('permissions/form.html', group=group, permissions=permissions)
