from datetime import date
from app.extensions import db
from app.models import User, Permission, PermissionGroup, CompanySettings, OrganizationUnit, Employee, Complaint

PERMISSIONS = [
    ('dashboard.view', 'عرض لوحة التحكم', 'لوحة التحكم'),
    ('employees.view', 'عرض الموظفين', 'الموظفون'),
    ('employees.create', 'إضافة موظف', 'الموظفون'),
    ('employees.edit', 'تعديل موظف', 'الموظفون'),
    ('employees.delete', 'حذف موظف', 'الموظفون'),
    ('complaints.view', 'عرض الشكاوى', 'الشكاوى'),
    ('complaints.create', 'إضافة شكوى', 'الشكاوى'),
    ('complaints.edit', 'تعديل الشكاوى', 'الشكاوى'),
    ('complaints.complete', 'تحويل الشكوى إلى منجزة', 'الشكاوى'),
    ('complaints.reopen', 'إرجاع الشكوى إلى غير منجزة', 'الشكاوى'),
    ('complaints.delete', 'حذف الشكاوى', 'الشكاوى'),
    ('attachments.upload', 'رفع مرفق PDF', 'المرفقات'),
    ('complaints.attachments.view', 'مشاهدة مرفق PDF للشكاوى', 'المرفقات'),
    ('complaints.attachments.delete', 'حذف مرفق PDF للشكاوى', 'المرفقات'),
    ('attachments.view', 'مشاهدة مرفق PDF', 'المرفقات'),
    ('attachments.delete', 'حذف مرفق PDF', 'المرفقات'),
    ('attachments.replace', 'استبدال مرفق PDF', 'المرفقات'),
    ('reports.view', 'عرض التقارير', 'التقارير'),
    ('reports.export_excel', 'تصدير Excel', 'التقارير'),
    ('reports.print_pdf', 'طباعة PDF', 'التقارير'),
    ('org.view', 'عرض الهيكل التنظيمي', 'الهيكل التنظيمي'),
    ('org.manage', 'إدارة الهيكل التنظيمي', 'الهيكل التنظيمي'),
    ('users.view', 'عرض المستخدمين', 'المستخدمون'),
    ('users.manage', 'إدارة المستخدمين', 'المستخدمون'),
    ('permissions.view', 'عرض مجموعات الصلاحيات', 'الصلاحيات'),
    ('permissions.manage', 'إدارة مجموعات الصلاحيات', 'الصلاحيات'),
    ('settings.manage', 'إدارة إعدادات الشركة', 'الإعدادات'),
    ('backup.manage', 'النسخ الاحتياطي والاستعادة', 'النسخ الاحتياطي'),
]

GROUPS = {
    'مسؤول النظام': ['*'],
    'مدخل بيانات': ['employees.view','employees.create','complaints.view','complaints.create','attachments.upload','attachments.view','complaints.attachments.view','dashboard.view'],
    'مسؤول الشكاوى': ['complaints.view','complaints.edit','complaints.complete','reports.view','dashboard.view','attachments.view','complaints.attachments.view'],
    'مشاهد تقارير': ['reports.view','reports.export_excel','reports.print_pdf','dashboard.view'],
}

def _unit(name, level, parent=None):
    unit = OrganizationUnit.query.filter_by(name=name, parent=parent).first()
    if not unit:
        unit = OrganizationUnit(name=name, level=level, parent=parent, is_active=True)
        db.session.add(unit)
        db.session.flush()
    return unit

def seed_sample_data(admin):
    """إضافة بيانات فحص متنوعة مرة واحدة فقط عند عدم وجود موظفين وشكاوى."""
    if Employee.query.count() > 0 or Complaint.query.count() > 0:
        return

    root = _unit('الشركة العامة لخدمات الملاحة الجوية', 1)
    tech = _unit('قسم تكنولوجيا المعلومات', 2, root)
    systems = _unit('شعبة الأنظمة', 3, tech)
    programming = _unit('وحدة البرمجة', 4, systems)
    support = _unit('وحدة الدعم الفني', 4, systems)
    admin_dept = _unit('قسم الشؤون الإدارية', 2, root)
    hr = _unit('شعبة الموارد البشرية', 3, admin_dept)
    archive = _unit('وحدة الأرشفة', 4, admin_dept)
    ops = _unit('قسم العمليات الجوية', 2, root)
    control = _unit('شعبة المراقبة الجوية', 3, ops)
    db.session.flush()

    employees = [
        Employee(full_name='أحمد علي حسن', employee_no='1001', phone='07700000001', email='ahmed.ali@example.com', organization_unit=programming, last_modified_by_id=admin.id),
        Employee(full_name='سارة محمد كاظم', employee_no='1002', phone='07700000002', email='sara.m@example.com', organization_unit=support, last_modified_by_id=admin.id),
        Employee(full_name='حيدر جاسم عبد', employee_no='1003', phone='07700000003', email='haider.j@example.com', organization_unit=hr, last_modified_by_id=admin.id),
        Employee(full_name='مريم صباح ناصر', employee_no='1004', phone='07700000004', email='maryam.s@example.com', organization_unit=archive, last_modified_by_id=admin.id),
        Employee(full_name='علي فاضل كريم', employee_no='1005', phone='07700000005', email='ali.f@example.com', organization_unit=control, last_modified_by_id=admin.id),
        Employee(full_name='زينب قاسم راضي', employee_no='1006', phone='07700000006', email='zainab.q@example.com', organization_unit=programming, last_modified_by_id=admin.id),
    ]
    db.session.add_all(employees)
    db.session.flush()

    samples = [
        ('ش-2026-0001', date(2026, 1, 15), employees[0], 'تأخر إنجاز معاملة إدارية', 'شكوى حول تأخر إنجاز معاملة مرتبطة بالإجازات.', 'منجزة', 'تمت مراجعة الإجراءات وإنجاز المعاملة.', date(2026, 1, 20), 'أغلقت بعد تأكيد الموظف.'),
        ('ش-2026-0002', date(2026, 2, 2), employees[1], 'مشكلة في جهاز الحاسوب', 'تعطل متكرر في جهاز العمل أثر على إنجاز المهام.', 'غير منجزة', None, None, None),
        ('ش-2026-0003', date(2026, 2, 18), employees[2], 'طلب متابعة مستحقات مالية', 'طلب تدقيق مستحقات مالية لم يتم إدراجها ضمن الكشف.', 'منجزة', 'تمت مخاطبة الحسابات وتصحيح الكشف.', date(2026, 2, 25), 'تمت المعالجة بالتنسيق مع الحسابات.'),
        ('ش-2026-0004', date(2026, 3, 7), employees[3], 'ملاحظة على بيئة العمل', 'وجود نقص في مستلزمات الأرشفة اليومية.', 'غير منجزة', None, None, None),
        ('ش-2026-0005', date(2026, 4, 11), employees[4], 'تداخل في جدول المناوبات', 'تسجيل مناوبتين متداخلتين للموظف في نفس الفترة.', 'منجزة', 'تم تعديل جدول المناوبات واعتماد النسخة الصحيحة.', date(2026, 4, 13), 'تم إشعار مسؤول الشعبة.'),
        ('ش-2026-0006', date(2026, 5, 3), employees[5], 'مشكلة في صلاحيات الدخول', 'عدم القدرة على الدخول إلى أحد الأنظمة الداخلية.', 'غير منجزة', None, None, None),
        ('ش-2026-0007', date(2026, 6, 22), employees[0], 'طلب تحديث بيانات وظيفية', 'وجود اختلاف في بيانات الجهة التنظيمية ضمن السجلات.', 'منجزة', 'تم تحديث البيانات بعد مطابقتها مع الموارد البشرية.', date(2026, 6, 24), 'تم حفظ نسخة من التصحيح.'),
        ('ش-2026-0008', date(2026, 7, 5), employees[2], 'تأخر رد على كتاب داخلي', 'لم يصل الرد على كتاب داخلي ضمن المدة المتوقعة.', 'غير منجزة', None, None, None),
    ]

    for no, cdate, emp, title, details, status, action, completion, notes in samples:
        db.session.add(Complaint(
            complaint_no=no,
            complaint_date=cdate,
            employee=emp,
            title=title,
            details=details,
            status=status,
            action_taken=action,
            completion_date=completion,
            processing_notes=notes,
            created_by_id=admin.id,
            updated_by_id=admin.id,
        ))
    db.session.commit()

def seed_defaults():
    company = CompanySettings.query.first()
    if not company:
        company = CompanySettings()
        db.session.add(company)
        db.session.flush()
    if not company.company_name_ar:
        company.company_name_ar = 'الشركة العامة لخدمات الملاحة الجوية'
        company.company_name_en = 'General Company for Air Navigation Services'
        company.abbreviation = 'GCANS'
        company.phone = '0000'
        company.email = 'info@example.com'

    existing_codes = {p.code for p in Permission.query.all()}
    for code, name, module in PERMISSIONS:
        if code not in existing_codes:
            db.session.add(Permission(code=code, name=name, module=module))
    db.session.commit()

    all_permissions = Permission.query.all()
    by_code = {p.code: p for p in all_permissions}
    for group_name, codes in GROUPS.items():
        group = PermissionGroup.query.filter_by(name=group_name).first()
        if not group:
            group = PermissionGroup(name=group_name, description='مجموعة افتراضية', is_default=True)
            db.session.add(group)
        group.permissions = all_permissions if codes == ['*'] else [by_code[c] for c in codes if c in by_code]
    db.session.commit()

    admin_group = PermissionGroup.query.filter_by(name='مسؤول النظام').first()

    old_designer = User.query.filter_by(username='designer').first()
    admin = User.query.filter_by(username='admin').first()
    if old_designer and not admin:
        old_designer.username = 'admin'
        old_designer.full_name = 'مسؤول النظام'
        old_designer.is_active = True
        old_designer.is_system_designer = True
        if admin_group and admin_group not in old_designer.groups:
            old_designer.groups.append(admin_group)
        db.session.commit()
        admin = old_designer

    if not admin:
        admin = User(full_name='مسؤول النظام', username='admin', is_active=True, is_system_designer=True)
        admin.set_password('admin123')
        if admin_group:
            admin.groups.append(admin_group)
        db.session.add(admin)
        db.session.commit()
    else:
        admin.full_name = admin.full_name or 'مسؤول النظام'
        admin.is_active = True
        admin.is_system_designer = True
        if admin_group and admin_group not in admin.groups:
            admin.groups.append(admin_group)
        db.session.commit()

    seed_sample_data(admin)


def enrich_sample_data(admin):
    """توسيع بيانات الفحص للنسخة النهائية عند الحاجة."""
    if Employee.query.count() >= 30 and Complaint.query.count() >= 100:
        return
    root = OrganizationUnit.query.first() or _unit('الشركة العامة لخدمات الملاحة الجوية', 1)
    depts = OrganizationUnit.query.filter_by(is_active=True).all()
    if not depts:
        depts = [root]
    base_names = [
        'مصطفى ناظم حسين','نور علي حميد','كرار سامي عبد','دعاء فاضل مهدي','مرتضى قاسم جبار','رنا أحمد صالح','محمد جاسم كاظم','أمير حيدر ناصر','لبنى كريم عباس','حسين صباح راضي',
        'فاطمة علي جاسم','سجاد محمد هاشم','آيات قاسم مهدي','حسن طارق كريم','هدى عبد الله علي','باسم جبار حسين','زهراء فاضل حميد','عمر ناظم كامل','أمل صباح حسن','منتظر علي عبد',
        'نبأ كاظم جاسم','ياسر محمد فاضل','أحمد ستار رحيم','مها حيدر عبد','عقيل قاسم ناصر','سارة جبار كاظم','أثير صباح علي','مروة كريم محمد','علياء حسين فاضل','قصي ناظم عبد'
    ]
    idx = Employee.query.count() + 1
    for name in base_names:
        if Employee.query.filter_by(full_name=name).first():
            continue
        unit = depts[idx % len(depts)]
        emp_no = str(2000 + idx)
        db.session.add(Employee(full_name=name, employee_no=emp_no, phone=f'0780{idx:07d}', email=f'emp{idx}@example.com', organization_unit=unit, last_modified_by_id=admin.id))
        idx += 1
        if Employee.query.count() + idx >= 40:
            pass
    db.session.flush()
    employees = Employee.query.all()
    titles = ['تأخر إنجاز معاملة','مشكلة في صلاحيات النظام','ملاحظة على بيئة العمل','طلب متابعة إدارية','تداخل في جدول العمل','نقص في المستلزمات','تحديث بيانات وظيفية','تأخر الرد على كتاب','مشكلة في جهاز الحاسوب','طلب تدقيق إجراء']
    details = ['تم إدخال هذه الشكوى لأغراض اختبار النظام والتقارير.', 'شكوى تجريبية لاختبار البحث والفلاتر وحالات الإنجاز.', 'بيانات اختبارية تساعد على فحص لوحة التحكم والتصدير.']
    current = Complaint.query.count()
    year = 2026
    while current < 100:
        seq = current + 1
        month = ((seq - 1) % 12) + 1
        day = ((seq * 3) % 27) + 1
        status = 'منجزة' if seq % 3 != 0 else 'غير منجزة'
        completion = date(year, month, min(day + 2, 28)) if status == 'منجزة' else None
        db.session.add(Complaint(
            complaint_no=f'ش-{year}-{seq:04d}', complaint_date=date(year, month, day), employee=employees[seq % len(employees)],
            title=titles[seq % len(titles)], details=details[seq % len(details)], status=status,
            action_taken='تم اتخاذ الإجراء المناسب وإغلاق الشكوى.' if status == 'منجزة' else None,
            completion_date=completion, processing_notes='ملاحظة اختبارية للمعالجة.' if status == 'منجزة' else None,
            created_by_id=admin.id, updated_by_id=admin.id))
        current += 1
    db.session.commit()

# إعادة تعريف seed_defaults لإضافة التوسعة دون المساس بالمنطق السابق
_old_seed_defaults = seed_defaults
def seed_defaults():
    _old_seed_defaults()
    admin = User.query.filter_by(username='admin').first()
    if admin:
        enrich_sample_data(admin)
