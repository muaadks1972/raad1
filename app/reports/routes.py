from datetime import datetime, date
from io import BytesIO
from flask import Blueprint, render_template, request, flash, send_file, g
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter
from app.auth.routes import login_required, permission_required
from app.models import Complaint

reports_bp = Blueprint('reports', __name__)

REPORT_TYPES = {
    'all': 'تقرير كل الشكاوى',
    'completed': 'تقرير الشكاوى المنجزة',
    'pending': 'تقرير الشكاوى غير المنجزة',
}

FIELDS = [
    ('complaint_no', 'رقم الشكوى', True),
    ('complaint_date', 'تاريخ تقديم الشكوى', True),
    ('employee_name', 'اسم الموظف', True),
    ('employee_no', 'الرقم الوظيفي', False),
    ('phone', 'الهاتف', False),
    ('email', 'البريد الإلكتروني', False),
    ('organization', 'جهة الموظف', False),
    ('title', 'عنوان الشكوى', False),
    ('details', 'تفاصيل الشكوى', False),
    ('status', 'الحالة', False),
    ('completion_date', 'تاريخ الإنجاز', False),
    ('action_taken', 'الإجراء المتخذ', False),
    ('processing_notes', 'ملاحظات المعالجة', False),
    ('created_by', 'مدخل البيانات', False),
    ('updated_by', 'آخر مستخدم عدّل', False),
    ('updated_at', 'تاريخ آخر تعديل', False),
]

DEFAULT_FIELDS = [code for code, _label, default in FIELDS if default]
VALID_FIELD_CODES = {code for code, _label, _default in FIELDS}
FIELD_LABELS = {code: label for code, label, _default in FIELDS}


def parse_date(value, field_name):
    value = (value or '').strip()
    if not value:
        return None
    for fmt in ('%d/%m/%Y', '%Y-%m-%d'):
        try:
            return datetime.strptime(value, fmt).date()
        except ValueError:
            continue
    flash(f'{field_name} غير صحيح. الصيغة المطلوبة dd/mm/yyyy', 'danger')
    return 'invalid'


def fmt_date(value):
    return value.strftime('%d/%m/%Y') if value else ''


def fmt_datetime(value):
    return value.strftime('%d/%m/%Y %H:%M') if value else ''


def complaint_value(complaint, field):
    employee = complaint.employee
    values = {
        'complaint_no': complaint.complaint_no,
        'complaint_date': fmt_date(complaint.complaint_date),
        'employee_name': employee.full_name if employee else '',
        'employee_no': employee.employee_no if employee and employee.employee_no else '',
        'phone': employee.phone if employee and employee.phone else '',
        'email': employee.email if employee and employee.email else '',
        'organization': employee.organization_unit.full_path() if employee and employee.organization_unit else '',
        'title': complaint.title or '',
        'details': complaint.details or '',
        'status': complaint.status or '',
        'completion_date': fmt_date(complaint.completion_date),
        'action_taken': complaint.action_taken or '',
        'processing_notes': complaint.processing_notes or '',
        'created_by': complaint.created_by.full_name if complaint.created_by else '',
        'updated_by': complaint.updated_by.full_name if complaint.updated_by else '',
        'updated_at': fmt_datetime(complaint.updated_at),
    }
    return values.get(field, '')


def selected_fields_from_request():
    selected = request.values.getlist('fields')
    if not selected:
        selected = DEFAULT_FIELDS.copy()
    selected = [f for f in selected if f in VALID_FIELD_CODES]
    return selected or DEFAULT_FIELDS.copy()


def build_query(report_type, start_date=None, end_date=None):
    query = Complaint.query
    if report_type == 'completed':
        query = query.filter(Complaint.status == 'منجزة')
    elif report_type == 'pending':
        query = query.filter(Complaint.status == 'غير منجزة')
    if start_date:
        query = query.filter(Complaint.complaint_date >= start_date)
    if end_date:
        query = query.filter(Complaint.complaint_date <= end_date)
    return query.order_by(Complaint.complaint_date.desc(), Complaint.id.desc())


def read_filters():
    report_type = request.values.get('report_type', 'all')
    if report_type not in REPORT_TYPES:
        report_type = 'all'
    start_date = parse_date(request.values.get('date_from'), 'من تاريخ')
    end_date = parse_date(request.values.get('date_to'), 'إلى تاريخ')
    if start_date == 'invalid' or end_date == 'invalid':
        return report_type, None, None, False
    if start_date and end_date and start_date > end_date:
        flash('تاريخ البداية يجب أن لا يكون بعد تاريخ النهاية.', 'danger')
        return report_type, start_date, end_date, False
    return report_type, start_date, end_date, True


def get_report_payload():
    report_type, start_date, end_date, valid = read_filters()
    selected_fields = selected_fields_from_request()
    complaints = []
    summary = {'total': 0, 'completed': 0, 'pending': 0}
    if valid:
        complaints = build_query(report_type, start_date, end_date).all()
        summary['total'] = len(complaints)
        summary['completed'] = sum(1 for c in complaints if c.status == 'منجزة')
        summary['pending'] = sum(1 for c in complaints if c.status == 'غير منجزة')
    return report_type, start_date, end_date, selected_fields, complaints, summary, valid


@reports_bp.route('/', methods=['GET', 'POST'])
@login_required
@permission_required('reports.view')
def index():
    report_type, start_date, end_date, selected_fields, complaints, summary, valid = get_report_payload()
    show_results = request.method == 'POST' and valid
    return render_template(
        'reports/index.html',
        report_types=REPORT_TYPES,
        fields=FIELDS,
        field_labels=FIELD_LABELS,
        report_type=report_type,
        date_from=fmt_date(start_date),
        date_to=fmt_date(end_date),
        selected_fields=selected_fields,
        complaints=complaints,
        summary=summary,
        show_results=show_results,
        complaint_value=complaint_value,
    )


@reports_bp.route('/print', methods=['POST'])
@login_required
@permission_required('reports.print_pdf')
def print_report():
    report_type, start_date, end_date, selected_fields, complaints, summary, valid = get_report_payload()
    if not valid:
        complaints = []
    return render_template(
        'reports/print.html',
        report_title=REPORT_TYPES.get(report_type, REPORT_TYPES['all']),
        field_labels=FIELD_LABELS,
        selected_fields=selected_fields,
        complaints=complaints,
        summary=summary,
        date_from=fmt_date(start_date) or 'غير محدد',
        date_to=fmt_date(end_date) or 'غير محدد',
        complaint_value=complaint_value,
        generated_by=g.user.full_name,
        generated_at=datetime.now().strftime('%d/%m/%Y %H:%M'),
    )


@reports_bp.route('/excel', methods=['POST'])
@login_required
@permission_required('reports.export_excel')
def export_excel():
    report_type, start_date, end_date, selected_fields, complaints, summary, valid = get_report_payload()
    if not valid:
        complaints = []
    wb = Workbook()
    ws = wb.active
    ws.title = 'تقرير الشكاوى'
    ws.sheet_view.rightToLeft = True

    report_title = REPORT_TYPES.get(report_type, REPORT_TYPES['all'])
    headers = [FIELD_LABELS[f] for f in selected_fields]
    max_col = max(1, len(headers))

    ws.merge_cells(start_row=1, start_column=1, end_row=1, end_column=max_col)
    ws.cell(1, 1, report_title).font = Font(bold=True, size=16)
    ws.cell(1, 1).alignment = Alignment(horizontal='center')
    ws.merge_cells(start_row=2, start_column=1, end_row=2, end_column=max_col)
    ws.cell(2, 1, f'الفترة: من {fmt_date(start_date) or "غير محدد"} إلى {fmt_date(end_date) or "غير محدد"}').alignment = Alignment(horizontal='center')

    ws.append([])
    ws.append([f'إجمالي الشكاوى: {summary["total"]}', f'المنجزة: {summary["completed"]}', f'غير المنجزة: {summary["pending"]}'])
    ws.append([])
    ws.append(headers)

    header_row = ws.max_row
    fill = PatternFill('solid', fgColor='1F2937')
    thin = Side(style='thin', color='D1D5DB')
    for cell in ws[header_row]:
        cell.font = Font(bold=True, color='FFFFFF')
        cell.fill = fill
        cell.alignment = Alignment(horizontal='center', vertical='center')
        cell.border = Border(top=thin, left=thin, right=thin, bottom=thin)

    for complaint in complaints:
        ws.append([complaint_value(complaint, f) for f in selected_fields])

    for row in ws.iter_rows(min_row=header_row + 1, max_row=ws.max_row):
        for cell in row:
            cell.alignment = Alignment(horizontal='right', vertical='top', wrap_text=True)
            cell.border = Border(top=thin, left=thin, right=thin, bottom=thin)

    widths = {'A': 18, 'B': 18, 'C': 24}
    for idx in range(1, max_col + 1):
        letter = get_column_letter(idx)
        ws.column_dimensions[letter].width = widths.get(letter, 24)
    ws.freeze_panes = ws.cell(row=header_row + 1, column=1)

    output = BytesIO()
    wb.save(output)
    output.seek(0)
    filename = f'report_complaints_{datetime.now().strftime("%Y%m%d_%H%M")}.xlsx'
    return send_file(output, as_attachment=True, download_name=filename, mimetype='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
