from datetime import datetime, date, timezone
from sqlalchemy import (
    Boolean,
    Date,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship
from .extensions import db


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class User(db.Model):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    display_name: Mapped[str] = mapped_column(String(120), nullable=False, default="Founder")
    username_or_email: Mapped[str] = mapped_column(String(180), unique=True, nullable=False, index=True)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    preferred_language: Mapped[str] = mapped_column(String(8), nullable=False, default="en")
    is_guest: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, index=True)
    email_verified: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    email_verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    email_verify_token_hash: Mapped[str | None] = mapped_column(String(128), nullable=True)
    email_verify_expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    email_verify_sent_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    privacy_consent_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)

    profiles: Mapped[list["BusinessProfile"]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )
    chat_sessions: Mapped[list["ChatSession"]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )
    scheme_progress: Mapped[list["SchemeUserProgress"]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )
    audit_logs: Mapped[list["SecurityAuditLog"]] = relationship(
        back_populates="user", passive_deletes=True
    )

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "display_name": self.display_name,
            "username_or_email": self.username_or_email,
            "preferred_language": self.preferred_language,
            "is_guest": self.is_guest,
            "email_verified": bool(self.email_verified),
            "email_verified_at": self.email_verified_at.isoformat() if self.email_verified_at else None,
            "email_verify_sent_at": self.email_verify_sent_at.isoformat() if self.email_verify_sent_at else None,
            "privacy_consent_at": self.privacy_consent_at.isoformat() if self.privacy_consent_at else None,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class BusinessProfile(db.Model):
    __tablename__ = "business_profiles"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    business_name: Mapped[str] = mapped_column(String(160), nullable=False, default="")
    category: Mapped[str] = mapped_column(String(100), nullable=False, default="micro_retail")
    state_city: Mapped[str] = mapped_column(String(140), nullable=False, default="")
    budget_inr: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    skills_summary: Mapped[str] = mapped_column(Text, nullable=False, default="")
    target_customers: Mapped[str] = mapped_column(Text, nullable=False, default="")
    stage: Mapped[str] = mapped_column(String(50), nullable=False, default="idea")
    current_step: Mapped[str] = mapped_column(String(50), nullable=False, default="saathi")
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow
    )

    user: Mapped["User"] = relationship(back_populates="profiles")
    chat_sessions: Mapped[list["ChatSession"]] = relationship(
        back_populates="profile", cascade="all, delete-orphan"
    )
    validation_items: Mapped[list["ValidationItem"]] = relationship(
        back_populates="profile", cascade="all, delete-orphan"
    )
    business_plans: Mapped[list["BusinessPlan"]] = relationship(
        back_populates="profile", cascade="all, delete-orphan"
    )
    calculator_snapshots: Mapped[list["CalculatorSnapshot"]] = relationship(
        back_populates="profile", cascade="all, delete-orphan"
    )
    ledger_entries: Mapped[list["LedgerEntry"]] = relationship(
        back_populates="profile", cascade="all, delete-orphan"
    )
    inventory_items: Mapped[list["InventoryItem"]] = relationship(
        back_populates="profile", cascade="all, delete-orphan"
    )
    daily_tasks: Mapped[list["DailyTask"]] = relationship(
        back_populates="profile", cascade="all, delete-orphan"
    )

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "user_id": self.user_id,
            "business_name": self.business_name,
            "category": self.category,
            "state_city": self.state_city,
            "budget_inr": self.budget_inr,
            "skills_summary": self.skills_summary,
            "target_customers": self.target_customers,
            "stage": self.stage,
            "current_step": self.current_step,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }


class ChatSession(db.Model):
    __tablename__ = "chat_sessions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    profile_id: Mapped[int] = mapped_column(
        ForeignKey("business_profiles.id", ondelete="CASCADE"), nullable=False, index=True
    )
    title: Mapped[str] = mapped_column(String(160), nullable=False, default="Saathi Session")
    language: Mapped[str] = mapped_column(String(8), nullable=False, default="en")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow
    )

    user: Mapped["User"] = relationship(back_populates="chat_sessions")
    profile: Mapped["BusinessProfile"] = relationship(back_populates="chat_sessions")
    messages: Mapped[list["ChatMessage"]] = relationship(
        back_populates="session", cascade="all, delete-orphan", order_by="ChatMessage.id"
    )

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "user_id": self.user_id,
            "profile_id": self.profile_id,
            "title": self.title,
            "language": self.language,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }


class ChatMessage(db.Model):
    __tablename__ = "chat_messages"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    session_id: Mapped[int] = mapped_column(
        ForeignKey("chat_sessions.id", ondelete="CASCADE"), nullable=False, index=True
    )
    role: Mapped[str] = mapped_column(String(20), nullable=False)
    content_text: Mapped[str] = mapped_column(Text, nullable=False)
    redacted_sensitive_flag: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    uncertainty_flag: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)

    session: Mapped["ChatSession"] = relationship(back_populates="messages")

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "session_id": self.session_id,
            "role": self.role,
            "content_text": self.content_text,
            "redacted_sensitive_flag": self.redacted_sensitive_flag,
            "uncertainty_flag": self.uncertainty_flag,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class ValidationItem(db.Model):
    __tablename__ = "validation_items"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    profile_id: Mapped[int] = mapped_column(
        ForeignKey("business_profiles.id", ondelete="CASCADE"), nullable=False, index=True
    )
    question_key: Mapped[str | None] = mapped_column(String(64), nullable=True, index=True)
    question_text: Mapped[str] = mapped_column(Text, nullable=False)
    question_text_en: Mapped[str | None] = mapped_column(Text, nullable=True)
    question_text_hi: Mapped[str | None] = mapped_column(Text, nullable=True)
    customer_response: Mapped[str] = mapped_column(Text, nullable=False, default="")
    is_completed: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    item_type: Mapped[str] = mapped_column(String(24), nullable=False, default="interview", index=True)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow
    )

    profile: Mapped["BusinessProfile"] = relationship(back_populates="validation_items")

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "profile_id": self.profile_id,
            "question_key": self.question_key,
            "question_text": self.question_text,
            "question_text_en": self.question_text_en,
            "question_text_hi": self.question_text_hi,
            "customer_response": self.customer_response,
            "is_completed": self.is_completed,
            "item_type": self.item_type,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }


class BusinessPlan(db.Model):
    __tablename__ = "business_plans"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    profile_id: Mapped[int] = mapped_column(
        ForeignKey("business_profiles.id", ondelete="CASCADE"), nullable=False, index=True
    )
    summary_text: Mapped[str] = mapped_column(Text, nullable=False, default="")
    pitch_text: Mapped[str] = mapped_column(Text, nullable=False, default="")
    action_checklist_json: Mapped[str] = mapped_column(Text, nullable=False, default="[]")
    budget_notes: Mapped[str] = mapped_column(Text, nullable=False, default="")
    user_approved: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    approved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow
    )

    profile: Mapped["BusinessProfile"] = relationship(back_populates="business_plans")

    def to_dict(self) -> dict:
        import json
        from .services.bilingual_defaults import normalize_checklist_entry

        try:
            raw_checklist = json.loads(self.action_checklist_json or "[]")
        except ValueError:
            raw_checklist = []
        checklist = [normalize_checklist_entry(item) for item in raw_checklist] if isinstance(raw_checklist, list) else []
        return {
            "id": self.id,
            "profile_id": self.profile_id,
            "summary_text": self.summary_text,
            "pitch_text": self.pitch_text,
            "action_checklist": checklist,
            "budget_notes": self.budget_notes,
            "user_approved": self.user_approved,
            "approved_at": self.approved_at.isoformat() if self.approved_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }


class CalculatorSnapshot(db.Model):
    __tablename__ = "calculator_snapshots"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    profile_id: Mapped[int] = mapped_column(
        ForeignKey("business_profiles.id", ondelete="CASCADE"), nullable=False, index=True
    )
    fixed_cost: Mapped[float] = mapped_column(Float, nullable=False)
    variable_cost_per_unit: Mapped[float] = mapped_column(Float, nullable=False)
    selling_price: Mapped[float] = mapped_column(Float, nullable=False)
    unit_cost: Mapped[float] = mapped_column(Float, nullable=False)
    margin_amount: Mapped[float] = mapped_column(Float, nullable=False)
    margin_percent: Mapped[float] = mapped_column(Float, nullable=False)
    breakeven_units: Mapped[float | None] = mapped_column(Float, nullable=True)
    breakeven_revenue: Mapped[float | None] = mapped_column(Float, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)

    profile: Mapped["BusinessProfile"] = relationship(back_populates="calculator_snapshots")

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "profile_id": self.profile_id,
            "fixed_cost": self.fixed_cost,
            "variable_cost_per_unit": self.variable_cost_per_unit,
            "selling_price": self.selling_price,
            "unit_cost": self.unit_cost,
            "margin_amount": self.margin_amount,
            "margin_percent": self.margin_percent,
            "breakeven_units": self.breakeven_units,
            "breakeven_revenue": self.breakeven_revenue,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class Scheme(db.Model):
    __tablename__ = "schemes"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    title_en: Mapped[str] = mapped_column(String(200), nullable=False)
    title_hi: Mapped[str] = mapped_column(String(200), nullable=False)
    category: Mapped[str] = mapped_column(String(80), nullable=False, index=True)
    state_scope: Mapped[str] = mapped_column(String(80), nullable=False, index=True)
    funding_type: Mapped[str] = mapped_column(String(80), nullable=False, index=True)
    eligibility_summary_en: Mapped[str] = mapped_column(Text, nullable=False)
    eligibility_summary_hi: Mapped[str] = mapped_column(Text, nullable=False)
    required_docs_json: Mapped[str] = mapped_column(Text, nullable=False, default="[]")
    deadline_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    application_url: Mapped[str] = mapped_column(String(300), nullable=False)
    source_name: Mapped[str] = mapped_column(String(160), nullable=False)
    source_url: Mapped[str] = mapped_column(String(300), nullable=False)
    last_verified_date: Mapped[date] = mapped_column(Date, nullable=False)
    data_status: Mapped[str] = mapped_column(String(24), nullable=False, default="snapshot", index=True)

    user_progress: Mapped[list["SchemeUserProgress"]] = relationship(
        back_populates="scheme", cascade="all, delete-orphan"
    )

    def to_dict(self) -> dict:
        import json

        try:
            docs = json.loads(self.required_docs_json or "[]")
        except ValueError:
            docs = []
        return {
            "id": self.id,
            "title_en": self.title_en,
            "title_hi": self.title_hi,
            "category": self.category,
            "state_scope": self.state_scope,
            "funding_type": self.funding_type,
            "eligibility_summary_en": self.eligibility_summary_en,
            "eligibility_summary_hi": self.eligibility_summary_hi,
            "required_docs": docs,
            "deadline_date": self.deadline_date.isoformat() if self.deadline_date else None,
            "application_url": self.application_url,
            "source_name": self.source_name,
            "source_url": self.source_url,
            "last_verified_date": self.last_verified_date.isoformat(),
            "data_status": self.data_status,
        }


class SchemeUserProgress(db.Model):
    __tablename__ = "scheme_user_progress"
    __table_args__ = (UniqueConstraint("user_id", "scheme_id", name="uq_user_scheme"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    scheme_id: Mapped[int] = mapped_column(
        ForeignKey("schemes.id", ondelete="CASCADE"), nullable=False, index=True
    )
    quiz_answers_json: Mapped[str] = mapped_column(Text, nullable=False, default="{}")
    checklist_state_json: Mapped[str] = mapped_column(Text, nullable=False, default="{}")
    draft_answers_json: Mapped[str] = mapped_column(Text, nullable=False, default="{}")
    user_approved: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow
    )

    user: Mapped["User"] = relationship(back_populates="scheme_progress")
    scheme: Mapped["Scheme"] = relationship(back_populates="user_progress")

    def to_dict(self) -> dict:
        import json

        def _load(raw: str, default):
            try:
                return json.loads(raw or "{}")
            except ValueError:
                return default

        return {
            "id": self.id,
            "user_id": self.user_id,
            "scheme_id": self.scheme_id,
            "quiz_answers": _load(self.quiz_answers_json, {}),
            "checklist_state": _load(self.checklist_state_json, {}),
            "draft_answers": _load(self.draft_answers_json, {}),
            "user_approved": self.user_approved,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }


class CSCCenter(db.Model):
    __tablename__ = "csc_centers"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(180), nullable=False)
    state: Mapped[str] = mapped_column(String(80), nullable=False, index=True)
    district_city: Mapped[str] = mapped_column(String(100), nullable=False, index=True)
    address: Mapped[str] = mapped_column(Text, nullable=False)
    services_summary: Mapped[str] = mapped_column(Text, nullable=False)
    contact_note: Mapped[str] = mapped_column(Text, nullable=False)
    source_url: Mapped[str] = mapped_column(String(300), nullable=False)
    last_verified_date: Mapped[date] = mapped_column(Date, nullable=False)

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "name": self.name,
            "state": self.state,
            "district_city": self.district_city,
            "address": self.address,
            "services_summary": self.services_summary,
            "contact_note": self.contact_note,
            "source_url": self.source_url,
            "last_verified_date": self.last_verified_date.isoformat(),
        }


class LedgerEntry(db.Model):
    __tablename__ = "ledger_entries"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    profile_id: Mapped[int] = mapped_column(
        ForeignKey("business_profiles.id", ondelete="CASCADE"), nullable=False, index=True
    )
    entry_type: Mapped[str] = mapped_column(String(20), nullable=False, index=True)
    title: Mapped[str] = mapped_column(String(180), nullable=False)
    amount_inr: Mapped[float] = mapped_column(Float, nullable=False)
    entry_date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    notes: Mapped[str] = mapped_column(Text, nullable=False, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)

    profile: Mapped["BusinessProfile"] = relationship(back_populates="ledger_entries")

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "profile_id": self.profile_id,
            "entry_type": self.entry_type,
            "title": self.title,
            "amount_inr": self.amount_inr,
            "entry_date": self.entry_date.isoformat(),
            "notes": self.notes,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class InventoryItem(db.Model):
    __tablename__ = "inventory_items"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    profile_id: Mapped[int] = mapped_column(
        ForeignKey("business_profiles.id", ondelete="CASCADE"), nullable=False, index=True
    )
    item_name: Mapped[str] = mapped_column(String(160), nullable=False)
    quantity: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    unit: Mapped[str] = mapped_column(String(40), nullable=False, default="units")
    reorder_threshold: Mapped[float] = mapped_column(Float, nullable=False, default=5.0)
    unit_price_inr: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow
    )

    profile: Mapped["BusinessProfile"] = relationship(back_populates="inventory_items")

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "profile_id": self.profile_id,
            "item_name": self.item_name,
            "quantity": self.quantity,
            "unit": self.unit,
            "reorder_threshold": self.reorder_threshold,
            "unit_price_inr": self.unit_price_inr,
            "low_stock": self.quantity <= self.reorder_threshold,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }


class DailyTask(db.Model):
    __tablename__ = "daily_tasks"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    profile_id: Mapped[int] = mapped_column(
        ForeignKey("business_profiles.id", ondelete="CASCADE"), nullable=False, index=True
    )
    title: Mapped[str] = mapped_column(String(220), nullable=False)
    due_date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    is_done: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)

    profile: Mapped["BusinessProfile"] = relationship(back_populates="daily_tasks")

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "profile_id": self.profile_id,
            "title": self.title,
            "due_date": self.due_date.isoformat(),
            "is_done": self.is_done,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class SecurityAuditLog(db.Model):
    __tablename__ = "security_audit_logs"
    __table_args__ = (Index("ix_audit_user_event", "user_id", "event_type"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True
    )
    event_type: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)

    user: Mapped["User | None"] = relationship(back_populates="audit_logs")

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "user_id": self.user_id,
            "event_type": self.event_type,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }
