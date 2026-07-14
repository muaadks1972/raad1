from datetime import datetime
from werkzeug.security import generate_password_hash, check_password_hash
from app.extensions import db

user_groups = db.Table(
    'user_groups',
    db.Column('user_id', db.Integer, db.ForeignKey('users.id'), primary_key=True),
    db.Column('group_id', db.Integer, db.ForeignKey('permission_groups.id'), primary_key=True)
)

group_permissions = db.Table(
    'group_permissions',
    db.Column('group_id', db.Integer, db.ForeignKey('permission_groups.id'), primary_key=True),
    db.Column('permission_id', db.Integer, db.ForeignKey('permissions.id'), primary_key=True)
)

class User(db.Model):
    __tablename__ = 'users'
    id = db.Column(db.Integer, primary_key=True)
    full_name = db.Column(db.String(150), nullable=False)
    username = db.Column(db.String(80), unique=True, nullable=False, index=True)
    password_hash = db.Column(db.String(255), nullable=False)
    is_active = db.Column(db.Boolean, default=True, nullable=False)
    is_system_designer = db.Column(db.Boolean, default=False, nullable=False)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    groups = db.relationship('PermissionGroup', secondary=user_groups, back_populates='users')

    def set_password(self, password):
        self.password_hash = generate_password_hash(password)

    def check_password(self, password):
        return check_password_hash(self.password_hash, password)

    def permissions_set(self):
        perms = set()
        for group in self.groups:
            for perm in group.permissions:
                perms.add(perm.code)
        return perms

    def has_permission(self, code):
        return self.is_system_designer or code in self.permissions_set()

class PermissionGroup(db.Model):
    __tablename__ = 'permission_groups'
    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(120), unique=True, nullable=False)
    description = db.Column(db.String(255))
    is_default = db.Column(db.Boolean, default=False)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    users = db.relationship('User', secondary=user_groups, back_populates='groups')
    permissions = db.relationship('Permission', secondary=group_permissions, back_populates='groups')

class Permission(db.Model):
    __tablename__ = 'permissions'
    id = db.Column(db.Integer, primary_key=True)
    code = db.Column(db.String(120), unique=True, nullable=False)
    name = db.Column(db.String(150), nullable=False)
    module = db.Column(db.String(80), nullable=False)
    groups = db.relationship('PermissionGroup', secondary=group_permissions, back_populates='permissions')

class CompanySettings(db.Model):
    __tablename__ = 'company_settings'
    id = db.Column(db.Integer, primary_key=True)
    company_name_ar = db.Column(db.String(200))
    company_name_en = db.Column(db.String(200))
    abbreviation = db.Column(db.String(50))
    website = db.Column(db.String(200))
    address = db.Column(db.String(255))
    phone = db.Column(db.String(80))
    email = db.Column(db.String(120))
    logo_path = db.Column(db.String(255))
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

class OrganizationUnit(db.Model):
    __tablename__ = 'organization_units'
    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(160), nullable=False)
    parent_id = db.Column(db.Integer, db.ForeignKey('organization_units.id'))
    level = db.Column(db.Integer, default=1, nullable=False)
    is_active = db.Column(db.Boolean, default=True, nullable=False)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    parent = db.relationship('OrganizationUnit', remote_side=[id], backref=db.backref('children', lazy='dynamic'))
    employees = db.relationship('Employee', back_populates='organization_unit')

    def full_path(self):
        parts = []
        node = self
        while node:
            parts.append(node.name)
            node = node.parent
        return ' / '.join(reversed(parts))

    def has_children(self):
        return self.children.count() > 0

class Employee(db.Model):
    __tablename__ = 'employees'
    id = db.Column(db.Integer, primary_key=True)
    full_name = db.Column(db.String(200), nullable=False, index=True)
    employee_no = db.Column(db.String(80), unique=True, nullable=True, index=True)
    phone = db.Column(db.String(80))
    email = db.Column(db.String(120))
    organization_unit_id = db.Column(db.Integer, db.ForeignKey('organization_units.id'), nullable=False)
    is_active = db.Column(db.Boolean, default=True, nullable=False)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    last_modified_by_id = db.Column(db.Integer, db.ForeignKey('users.id'))
    organization_unit = db.relationship('OrganizationUnit', back_populates='employees')
    last_modified_by = db.relationship('User')

class Complaint(db.Model):
    __tablename__ = 'complaints'
    id = db.Column(db.Integer, primary_key=True)
    complaint_no = db.Column(db.String(30), unique=True, nullable=False, index=True)
    complaint_date = db.Column(db.Date, nullable=False, index=True)
    employee_id = db.Column(db.Integer, db.ForeignKey('employees.id'), nullable=False)
    title = db.Column(db.String(255), nullable=False)
    details = db.Column(db.Text)
    status = db.Column(db.String(20), default='غير منجزة', nullable=False, index=True)
    action_taken = db.Column(db.Text)
    completion_date = db.Column(db.Date)
    processing_notes = db.Column(db.Text)
    created_by_id = db.Column(db.Integer, db.ForeignKey('users.id'))
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    updated_by_id = db.Column(db.Integer, db.ForeignKey('users.id'))
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    employee = db.relationship('Employee', backref=db.backref('complaints', lazy='dynamic', cascade='all, delete-orphan'))
    created_by = db.relationship('User', foreign_keys=[created_by_id])
    updated_by = db.relationship('User', foreign_keys=[updated_by_id])
    attachment = db.relationship('ComplaintAttachment', back_populates='complaint', uselist=False, cascade='all, delete-orphan')

class ComplaintAttachment(db.Model):
    __tablename__ = 'complaint_attachments'
    id = db.Column(db.Integer, primary_key=True)
    complaint_id = db.Column(db.Integer, db.ForeignKey('complaints.id'), unique=True, nullable=False)
    original_filename = db.Column(db.String(255), nullable=False)
    stored_filename = db.Column(db.String(255), nullable=False)
    uploaded_by_id = db.Column(db.Integer, db.ForeignKey('users.id'))
    uploaded_at = db.Column(db.DateTime, default=datetime.utcnow)
    complaint = db.relationship('Complaint', back_populates='attachment')
    uploaded_by = db.relationship('User')
