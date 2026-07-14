import os
import shutil
import zipfile
from datetime import datetime
from flask import Blueprint, render_template, request, redirect, url_for, flash, current_app, send_file, g
from werkzeug.utils import secure_filename
from PIL import Image
from app.extensions import db
from app.models import CompanySettings, User
from app.auth.routes import login_required, permission_required

settings_bp = Blueprint('settings', __name__)


def _company():
    company = CompanySettings.query.first()
    if not company:
        company = CompanySettings()
        db.session.add(company)
        db.session.commit()
    return company


@settings_bp.route('/company', methods=['GET', 'POST'])
@login_required
@permission_required('settings.manage')
def company_identity():
    company = _company()
    if request.method == 'POST':
        company.company_name_ar = request.form.get('company_name_ar', '').strip()
        company.company_name_en = request.form.get('company_name_en', '').strip()
        company.abbreviation = request.form.get('abbreviation', '').strip()
        company.website = request.form.get('website', '').strip()
        company.address = request.form.get('address', '').strip()
        company.phone = request.form.get('phone', '').strip()
        company.email = request.form.get('email', '').strip()
        logo = request.files.get('logo')
        if logo and logo.filename:
            allowed = ('.png', '.jpg', '.jpeg', '.webp')
            if not logo.filename.lower().endswith(allowed):
                flash('صيغة الشعار يجب أن تكون PNG أو JPG أو WEBP.', 'danger')
                return render_template('settings/company.html', company=company)
            logo_dir = os.path.join(current_app.root_path, 'static', 'uploads', 'company')
            os.makedirs(logo_dir, exist_ok=True)
            # حفظ الشعار بصيغة PNG شفافة حتى يأخذ خلفية النمط النهاري/الليلي.
            filename = 'company_logo.png'
            output_path = os.path.join(logo_dir, filename)
            try:
                img = Image.open(logo.stream).convert('RGBA')
                datas = img.getdata()
                new_data = []
                for r, g, b, a in datas:
                    # إزالة الخلفيات البيضاء أو القريبة جداً من الأبيض مع الحفاظ على ألوان الشعار.
                    if r > 240 and g > 240 and b > 240:
                        new_data.append((255, 255, 255, 0))
                    else:
                        new_data.append((r, g, b, a))
                img.putdata(new_data)
                img.save(output_path, 'PNG')
            except Exception:
                logo.stream.seek(0)
                logo.save(output_path)
            company.logo_path = f'uploads/company/{filename}'
        db.session.commit()
        flash('تم تحديث هوية الشركة.', 'success')
        return redirect(url_for('settings.company_identity'))
    return render_template('settings/company.html', company=company)


@settings_bp.route('/password', methods=['GET', 'POST'])
@login_required
def change_password():
    if request.method == 'POST':
        current = request.form.get('current_password', '')
        new = request.form.get('new_password', '')
        confirm = request.form.get('confirm_password', '')
        if not g.user.check_password(current):
            flash('كلمة المرور الحالية غير صحيحة.', 'danger')
        elif len(new) < 6:
            flash('كلمة المرور الجديدة يجب أن لا تقل عن 6 أحرف.', 'danger')
        elif new != confirm:
            flash('تأكيد كلمة المرور غير مطابق.', 'danger')
        else:
            user = User.query.get(g.user.id)
            user.set_password(new)
            db.session.commit()
            flash('تم تغيير كلمة المرور بنجاح.', 'success')
            return redirect(url_for('main.dashboard'))
    return render_template('settings/password.html')


@settings_bp.route('/backup', methods=['GET', 'POST'])
@login_required
@permission_required('backup.manage')
def backup_restore():
    if request.method == 'POST':
        action = request.form.get('action')
        if action == 'backup':
            return create_backup()
        if action == 'restore':
            return restore_backup()
    backups = []
    folder = current_app.config['BACKUP_FOLDER']
    os.makedirs(folder, exist_ok=True)
    for name in sorted(os.listdir(folder), reverse=True):
        if name.endswith('.zip'):
            path = os.path.join(folder, name)
            backups.append({'name': name, 'size': os.path.getsize(path)})
    return render_template('settings/backup.html', backups=backups)


def create_backup():
    ts = datetime.now().strftime('%Y-%m-%d_%H%M')
    filename = f'backup_complaints_{ts}.zip'
    backup_path = os.path.join(current_app.config['BACKUP_FOLDER'], filename)
    instance_path = current_app.instance_path
    db_path = os.path.join(instance_path, 'complaints.db')
    uploads_path = current_app.config['UPLOAD_FOLDER']
    with zipfile.ZipFile(backup_path, 'w', zipfile.ZIP_DEFLATED) as zf:
        if os.path.exists(db_path):
            zf.write(db_path, 'instance/complaints.db')
        if os.path.isdir(uploads_path):
            for root, _, files in os.walk(uploads_path):
                for file in files:
                    full = os.path.join(root, file)
                    rel = os.path.relpath(full, os.path.dirname(uploads_path))
                    zf.write(full, os.path.join('uploads', rel))
        zf.writestr('backup_info.txt', f'Employee Complaints Backup\nCreated: {datetime.now()}\n')
    return send_file(backup_path, as_attachment=True, download_name=filename)


def restore_backup():
    file = request.files.get('backup_file')
    confirm = request.form.get('confirm_restore') == 'YES'
    if not confirm:
        flash('يجب كتابة YES لتأكيد الاستعادة واستبدال البيانات الحالية.', 'danger')
        return redirect(url_for('settings.backup_restore'))
    if not file or not file.filename.lower().endswith('.zip'):
        flash('يرجى اختيار ملف نسخة احتياطية بصيغة ZIP.', 'danger')
        return redirect(url_for('settings.backup_restore'))
    temp_dir = os.path.join(current_app.config['BACKUP_FOLDER'], '_restore_temp')
    if os.path.exists(temp_dir):
        shutil.rmtree(temp_dir)
    os.makedirs(temp_dir, exist_ok=True)
    zip_path = os.path.join(temp_dir, secure_filename(file.filename) or 'restore.zip')
    file.save(zip_path)
    try:
        with zipfile.ZipFile(zip_path, 'r') as zf:
            members = zf.namelist()
            if 'instance/complaints.db' not in members:
                flash('النسخة غير صحيحة: لا تحتوي على قاعدة البيانات.', 'danger')
                return redirect(url_for('settings.backup_restore'))
            zf.extractall(temp_dir)
        db.session.remove()
        restored_db = os.path.join(temp_dir, 'instance', 'complaints.db')
        shutil.copy2(restored_db, os.path.join(current_app.instance_path, 'complaints.db'))
        restored_uploads = os.path.join(temp_dir, 'uploads', 'pdf')
        if os.path.isdir(restored_uploads):
            os.makedirs(current_app.config['UPLOAD_FOLDER'], exist_ok=True)
            for name in os.listdir(current_app.config['UPLOAD_FOLDER']):
                p = os.path.join(current_app.config['UPLOAD_FOLDER'], name)
                if os.path.isfile(p):
                    os.remove(p)
            for name in os.listdir(restored_uploads):
                shutil.copy2(os.path.join(restored_uploads, name), os.path.join(current_app.config['UPLOAD_FOLDER'], name))
        flash('تمت الاستعادة بنجاح. يفضل إيقاف النظام وتشغيله من جديد.', 'success')
    except zipfile.BadZipFile:
        flash('ملف النسخة الاحتياطية تالف أو غير صحيح.', 'danger')
    finally:
        if os.path.exists(temp_dir):
            shutil.rmtree(temp_dir, ignore_errors=True)
    return redirect(url_for('settings.backup_restore'))
