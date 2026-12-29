"""
Vercel entry for the SolarMind AI & physics service.

The FastAPI app lives in app/main.py, one directory above this function. The runtime
imports this file with the project root on the path in some versions and not in
others, so the root is added explicitly before the import. Every request path is
rewritten to this function by vercel.json, and the original path is preserved, so
/health, /predict and /physics/* reach the app exactly as they do in the container.
"""

import os
import sys

PROJECT_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if PROJECT_ROOT not in sys.path:
    sys.path.insert(0, PROJECT_ROOT)

from app.main import app  # noqa: E402  (the path has to be set before this import)

__all__ = ["app"]
