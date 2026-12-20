import os
from app import create_app

app = create_app()

if __name__ == "__main__":
    host = os.environ.get("FLASK_HOST", "127.0.0.1")
    port = int(os.environ.get("PORT") or os.environ.get("FLASK_PORT") or "5000")
    is_prod = os.environ.get("FLASK_ENV", "development").strip().lower() == "production"
    debug = False if is_prod else os.environ.get("FLASK_DEBUG", "false").strip().lower() in {"1", "true", "yes"}
    app.run(host=host, port=port, debug=debug, use_reloader=False, threaded=True)
