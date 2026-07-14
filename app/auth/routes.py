from functools import wraps
from flask import Blueprint, render_template, request, redirect, url_for, session, flash, g
from app.models import User


auth_bp = Blueprint('auth', __name__)

@auth_bp.before_app_request
def load_logged_in_user():
    user_id = session.get('user_id')
    g.user = User.query.get(user_id) if user_id else None


def login_required(view):
    @wraps(view)
    def wrapped_view(**kwargs):
        if g.user is None:
            return redirect(url_for('auth.login'))
        return view(**kwargs)
    return wrapped_view


def permission_required(code):
    def decorator(view):
        @wraps(view)
        def wrapped_view(**kwargs):
            if g.user is None:
                return redirect(url_for('auth.login'))
            if not g.user.has_permission(code):
                flash('لا تملك صلاحية تنفيذ هذه العملية.', 'danger')
                return redirect(url_for('main.dashboard'))
            return view(**kwargs)
        return wrapped_view
    return decorator

@auth_bp.route('/login', methods=['GET', 'POST'])
def login():
    if request.method == 'POST':
        username = request.form.get('username', '').strip()
        password = request.form.get('password', '')
        user = User.query.filter_by(username=username).first()
        if not user or not user.check_password(password):
            flash('اسم المستخدم أو كلمة المرور غير صحيحة.', 'danger')
        elif not user.is_active:
            flash('هذا المستخدم غير فعال.', 'danger')
        else:
            session.clear()
            session['user_id'] = user.id
            flash('تم تسجيل الدخول بنجاح.', 'success')
            return redirect(url_for('main.dashboard'))
    return render_template('auth/login.html')

@auth_bp.route('/logout')
def logout():
    session.clear()
    flash('تم تسجيل الخروج.', 'info')
    return redirect(url_for('auth.login'))
