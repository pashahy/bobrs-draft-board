"""Serve the generated Pages site locally, including ES modules on Windows."""

from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import sys


class PagesHandler(SimpleHTTPRequestHandler):
    extensions_map = {
        **SimpleHTTPRequestHandler.extensions_map,
        ".mjs": "text/javascript",
    }


if __name__ == "__main__":
    directory = Path(sys.argv[1] if len(sys.argv) > 1 else "_site")
    if not (directory / "index.html").is_file():
        raise SystemExit(f"Build the site first: {directory / 'index.html'}")
    port = int(sys.argv[2]) if len(sys.argv) > 2 else 8795
    print(f"http://localhost:{port}/", flush=True)
    with ThreadingHTTPServer(("127.0.0.1", port), partial(PagesHandler, directory=directory)) as server:
        server.serve_forever()
