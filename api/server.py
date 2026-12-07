#!/usr/bin/env python3
"""Local JSON API for the ThennanThoopu sample book.

    python3 api/server.py

Listens on 127.0.0.1:8765 and opens db/thennanthoopu.sqlite.
PORT and COCO_DB override those. Amounts are paise.

    POST /session/sample
    GET  /book
"""

from __future__ import annotations

import json
import os
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from app import handle

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_DB = ROOT / "db" / "thennanthoopu.sqlite"


def make_server(db_path: str, host: str = "127.0.0.1", port: int = 8765) -> ThreadingHTTPServer:
    class Handler(BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.1"

        def do_GET(self):
            self._go()

        def do_POST(self):
            self._go()

        def do_PATCH(self):
            self._go()

        def do_PUT(self):
            self._go()

        def do_DELETE(self):
            self._go()

        def _go(self):
            length = int(self.headers.get("Content-Length") or 0)
            body = self.rfile.read(length) if length else b""
            status, extra, payload = handle(db_path, self.command, self.path, dict(self.headers), body)
            raw = json.dumps(payload).encode()
            self.send_response(status)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(raw)))
            for key, value in extra:
                self.send_header(key, value)
            self.end_headers()
            self.wfile.write(raw)

        def log_message(self, fmt: str, *args) -> None:
            return

    server = ThreadingHTTPServer((host, port), Handler)
    server.db_path = db_path
    return server


def main() -> None:
    db_path = os.environ.get("COCO_DB", str(DEFAULT_DB))
    port = int(os.environ.get("PORT", "8765"))
    server = make_server(db_path, port=port)
    print(f"api\thttp://127.0.0.1:{port}")
    print(f"database\t{db_path}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
