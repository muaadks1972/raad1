from flask import Blueprint, render_template, request, redirect, url_for, flash
from app.extensions import db
from app.models import User, PermissionGroup
from app.auth.routes import login_required, permission_required

users_bp = Blueprint('users', __name__)

@users_bp.route('/')
@login_required
@permission_required('users.view')
def index():
    users = User.query.order_by(User.id.asc()).all()
    return render_template('users/index.html', users=users)

@users_bp.route('/create', methods=['GET', 'POST'])
@login_required
@permission_required('users.manage')
def create():
    groups = PermissionGroup.query.order_by(PermissionGroup.name).all()
    if request.method == 'POST':
        username = request.form.get('username','').strip()
        if User.query.filter_by(username=username).first():
            flash('اسم المستخدم موجود مسبقاً.', 'danger')
            return render_template('users/form.html', groups=groups, user=None)
        user = User(full_name=request.form.get('full_name','').strip(), username=username, is_active=bool(request.form.get('is_active')))
        user.set_password(request.form.get('password') or '123456')
        selected = request.form.getlist('groups')
        user.groups = PermissionGroup.query.filter(PermissionGroup.id.in_(selected)).all() if selected else []
        db.session.add(user); db.session.commit()
        flash('تمت إضافة المستخدم.', 'success')
        return redirect(url_for('users.index'))
    return render_template('users/form.html', groups=groups, user=None)

@users_bp.route('/<int:user_id>/edit', methods=['GET', 'POST'])
@login_required
@permission_required('users.manage')
def edit(user_id):
    user = User.query.get_or_404(user_id)
    groups = PermissionGroup.query.order_by(PermissionGroup.name).all()
    if request.method == 'POST':
        user.full_name = request.form.get('full_name','').strip()
        if not user.is_system_designer:
            user.is_active = bool(request.form.get('is_active'))
            selected = request.form.getlist('groups')
            user.groups = PermissionGroup.query.filter(PermissionGroup.id.in_(selected)).all() if selected else []
        password = request.form.get('password')
        if password:
            user.set_password(password)
        db.session.commit()
        flash('تم تحديث المستخدم.', 'success')
        return redirect(url_for('users.index'))
    return render_template('users/form.html', groups=groups, user=user)

@users_bp.route('/<int:user_id>/delete', methods=['POST'])
@login_required
@permission_required('users.manage')
def delete(user_id):
    user = User.query.get_or_404(user_id)
    if user.is_system_designer:
        flash('لا يمكن حذف حساب مسؤول النظام.', 'danger')
    else:
        db.session.delete(user); db.session.commit(); flash('تم حذف المستخدم.', 'success')
    return redirect(url_for('users.index'))
