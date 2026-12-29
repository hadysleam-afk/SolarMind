"""
Vercel entry for the SolarMind AI & physics service.

The FastAPI app lives in app/main.py, one directory above this function. The runtime
imports this file with the project root on the path in some versions and not in
others, so the root is added explicitly before the import.

The host also decides what path the function sees. A request for /health can arrive as
/health or as the function's own route (/api/index/health), and the first deployment
arrived as the latter: every request answered 404 because FastAPI was asked for a path
nobody registered. The wrapper below removes that prefix when it is present and leaves
an already-correct path alone, so the routes are the same whichever way the host calls.
"""

import os
import sys

PROJECT_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if PROJECT_ROOT not in sys.path:
    sys.path.insert(0, PROJECT_ROOT)

from app.main import app as fastapi_app  # noqa: E402  (the path has to be set first)

FUNCTION_PREFIX = "/api/index"


class StripFunctionPrefix:
    """Hand FastAPI the path the caller asked for, not the function's own route."""

    def __init__(self, asgi_app):
        self.asgi_app = asgi_app

    async def __call__(self, scope, receive, send):
        if scope.get("type") in ("http", "websocket"):
            path = scope.get("path", "")
            if path == FUNCTION_PREFIX or path.startswith(FUNCTION_PREFIX + "/"):
                trimmed = path[len(FUNCTION_PREFIX):] or "/"
                scope = dict(scope)
                scope["path"] = trimmed
                scope["raw_path"] = trimmed.encode()
        await self.asgi_app(scope, receive, send)


app = StripFunctionPrefix(fastapi_app)

__all__ = ["app"]
