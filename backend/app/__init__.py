import json
import os
import threading
from flask import Flask, jsonify, request, send_from_directory
from flask_cors import CORS
from sqlalchemy import event, inspect, text
from sqlalchemy.engine import Engine
from sqlalchemy.exc import OperationalError
from .config import Config, validate_production_config
from .extensions import db, limiter
from .routes import register_blueprints
from .security import verify_csrf_request

_DB_INIT_LOCK = threading.Lock()


@event.listens_for(Engine, "connect")
def _set_sqlite_pragma(dbapi_connection, connection_record):
    # Ensure foreign key constraints & ON DELETE cascades work in SQLite
    if dbapi_connection.__class__.__module__.startswith("sqlite3"):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()


def _ensure_migrations() -> None:
    """Safely add new columns and backfill bilingual defaults without wiping existing rows."""
    inspector = inspect(db.engine)
    tables = set(inspector.get_table_names())
    is_sqlite = db.engine.dialect.name == "sqlite"

    def _safe_add_column(table: str, col_name: str, col_def: str) -> None:
        try:
            with db.engine.begin() as conn:
                conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {col_name} {col_def}"))
        except OperationalError:
            # Column was likely added concurrently by another startup process
            pass

    if "users" in tables:
        existing_cols = {col["name"] for col in inspector.get_columns("users")}
        ts_type = "DATETIME" if is_sqlite else "TIMESTAMP WITH TIME ZONE"
        migrations = [
            ("email_verified", "BOOLEAN NOT NULL DEFAULT FALSE" if not is_sqlite else "BOOLEAN NOT NULL DEFAULT 0"),
            ("email_verified_at", ts_type),
            ("email_verify_token_hash", "VARCHAR(128)"),
            ("email_verify_expires_at", ts_type),
            ("email_verify_sent_at", ts_type),
        ]
        for col_name, col_def in migrations:
            if col_name not in existing_cols:
                _safe_add_column("users", col_name, col_def)

    if "validation_items" in tables:
        existing_v_cols = {col["name"] for col in inspector.get_columns("validation_items")}
        v_migrations = [
            ("question_key", "VARCHAR(64)"),
            ("question_text_en", "TEXT"),
            ("question_text_hi", "TEXT"),
        ]
        for col_name, col_def in v_migrations:
            if col_name not in existing_v_cols:
                _safe_add_column("validation_items", col_name, col_def)

        from .models import ValidationItem
        from .services.bilingual_defaults import match_validation_seed

        items_to_backfill = ValidationItem.query.filter(
            (ValidationItem.question_text_en.is_(None)) | (ValidationItem.question_text_hi.is_(None))
        ).all()
        changed = False
        for item in items_to_backfill:
            seed = match_validation_seed(item.question_text)
            if seed:
                item.question_key = seed["question_key"]
                item.question_text_en = seed["question_text_en"]
                item.question_text_hi = seed["question_text_hi"]
                changed = True
        if changed:
            db.session.commit()

    if "business_plans" in tables:
        from .models import BusinessPlan
        from .services.bilingual_defaults import normalize_checklist_entry

        plans = BusinessPlan.query.all()
        plans_changed = False
        for plan in plans:
            try:
                raw_list = json.loads(plan.action_checklist_json or "[]")
            except ValueError:
                continue
            if not isinstance(raw_list, list) or not raw_list:
                continue
            normalized = [normalize_checklist_entry(entry) for entry in raw_list]
            new_json = json.dumps(normalized, ensure_ascii=False)
            if new_json != plan.action_checklist_json:
                plan.action_checklist_json = new_json
                plans_changed = True
        if plans_changed:
            db.session.commit()


def create_app(config_overrides: dict | None = None) -> Flask:
    app = Flask(__name__, static_folder=None)
    app.config.from_object(Config)
    if config_overrides:
        app.config.update(config_overrides)

    validate_production_config(app.config)
    app.url_map.strict_slashes = False

    db.init_app(app)
    limiter.init_app(app)

    safe_origins = [o for o in app.config.get("CORS_ORIGINS", []) if o and o != "*"]
    if safe_origins:
        CORS(
            app,
            origins=safe_origins,
            supports_credentials=True,
            allow_headers=["Content-Type", "X-CSRF-Token"],
            methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        )

    register_blueprints(app)

    @app.get("/api/health")
    def health():
        return jsonify({"status": "ok"})

    @app.before_request
    def _csrf_guard():
        if request.path.startswith("/api/"):
            verify_csrf_request()

    @app.after_request
    def _security_headers(response):
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        response.headers["Content-Security-Policy"] = (
            "default-src 'self'; "
            "script-src 'self'; "
            "style-src 'self' 'unsafe-inline'; "
            "img-src 'self' data: blob:; "
            "connect-src 'self'; "
            "font-src 'self' data:; "
            "frame-ancestors 'none'; "
            "base-uri 'self'; "
            "form-action 'self'"
        )
        return response

    def _dist_dir() -> str:
        return os.path.abspath(str(app.config.get("FRONTEND_DIST_DIR") or ""))

    def _serve_spa_file(rel_path: str):
        dist = _dist_dir()
        if not dist or not os.path.isdir(dist):
            return jsonify({"error": "Frontend build not found. Run npm run build in frontend/."}), 404
        if rel_path:
            full_path = os.path.abspath(os.path.join(dist, rel_path))
            # Prevent path traversal outside frontend/dist
            if full_path.startswith(dist + os.sep) and os.path.isfile(full_path):
                return send_from_directory(dist, rel_path)
        index_path = os.path.join(dist, "index.html")
        if os.path.isfile(index_path):
            return send_from_directory(dist, "index.html")
        return jsonify({"error": "Frontend index.html not found."}), 404

    @app.get("/")
    def serve_root():
        return _serve_spa_file("")

    @app.get("/<path:req_path>")
    def serve_spa_or_asset(req_path: str):
        if req_path == "api" or req_path.startswith("api/"):
            return jsonify({"error": "API endpoint not found."}), 404
        return _serve_spa_file(req_path)

    @app.errorhandler(400)
    def handle_400(err):
        return jsonify({"error": getattr(err, "description", "Bad request.")}), 400

    @app.errorhandler(403)
    def handle_403(err):
        return jsonify({"error": getattr(err, "description", "Forbidden.")}), 403

    @app.errorhandler(404)
    def handle_404(err):
        if request.path == "/api" or request.path.startswith("/api/"):
            return jsonify({"error": getattr(err, "description", "API endpoint not found.")}), 404
        return _serve_spa_file("")

    @app.errorhandler(429)
    def handle_429(err):
        return jsonify({"error": "Too many requests. Please wait a moment and try again."}), 429

    with app.app_context():
        with _DB_INIT_LOCK:
            db.create_all()
            _ensure_migrations()
            if not app.config.get("TESTING"):
                from seed import seed_database

                try:
                    seed_database()
                except OperationalError:
                    db.session.rollback()

    return app
