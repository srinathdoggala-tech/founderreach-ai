import os

if os.getenv("VERCEL"):
    os.environ.setdefault("FINIMATIC_DISABLE_SCHEDULER", "1")
    os.environ.setdefault("FINIMATIC_TRANSPORT", "fake")

from app.main import app

__all__ = ["app"]
