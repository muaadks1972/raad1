import os
from flask import Flask
from config import Config
from app.extensions import db


def format_date(value):
    if not value:
        return '-'
    return value.strftime('%d/%m/%Y')

def format_datetime(value):
    if not value:
        return '-'
    return value.strftime('%d/%m/%Y %H:%M')



def create_app(config_class=Config):
    app = Flask(__name__, instance_relative_config=True)
    app.config.from_object(config_class)

    os.makedirs(app.instance_path, exist_ok=True)
    os.makedirs(app.config['UPLOAD_FOLDER'], exist_ok=True)
    os.makedirs(app.config['BACKUP_FOLDER'], exist_ok=True)

    db.init_app(app)
    app.jinja_env.filters['date_ar'] = format_date
    app.jinja_env.filters['datetime_ar'] = format_datetime

    @app.context_processor
    def inject_company_settings():
        try:
            from app.models import CompanySettings
            company = CompanySettings.query.first()
        except Exception:
            company = None
        return {'company_settings': company}

    from app.auth.routes import auth_bp
    from app.main.routes import main_bp
    from app.users.routes import users_bp
    from app.permissions.routes import permissions_bp
    from app.org.routes import org_bp
    from app.employees.routes import employees_bp
    from app.complaints.routes import complaints_bp
    from app.reports.routes import reports_bp
    from app.settings.routes import settings_bp

    app.register_blueprint(auth_bp)
    app.register_blueprint(main_bp)
    app.register_blueprint(users_bp, url_prefix='/users')
    app.register_blueprint(permissions_bp, url_prefix='/permissions')
    app.register_blueprint(org_bp, url_prefix='/org')
    app.register_blueprint(employees_bp, url_prefix='/employees')
    app.register_blueprint(complaints_bp, url_prefix='/complaints')
    app.register_blueprint(reports_bp, url_prefix='/reports')
    app.register_blueprint(settings_bp, url_prefix='/settings')

    with app.app_context():
        from app.models import User, Permission, PermissionGroup, CompanySettings, OrganizationUnit, Employee, Complaint, ComplaintAttachment
        db.create_all()
        from app.services.seed import seed_defaults
        seed_defaults()

    return app
