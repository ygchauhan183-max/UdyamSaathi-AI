from .auth import auth_bp
from .chat import chat_bp
from .plan import plan_bp
from .privacy import privacy_bp
from .run import run_bp
from .schemes import schemes_bp
from .validate import validate_bp


def register_blueprints(app) -> None:
    app.register_blueprint(auth_bp)
    app.register_blueprint(chat_bp)
    app.register_blueprint(validate_bp)
    app.register_blueprint(plan_bp)
    app.register_blueprint(schemes_bp)
    app.register_blueprint(run_bp)
    app.register_blueprint(privacy_bp)
