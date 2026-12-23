"""Local single-process launcher. Run from a Python 3.12 environment."""
import os
import sys
import socket
import threading
import webbrowser
from pathlib import Path

import uvicorn

if __name__ == "__main__":
    os.chdir(Path(__file__).resolve().parent)
    port = int(os.getenv("FOLIO_PORT", "8000"))
    with socket.socket() as probe:
        if probe.connect_ex(("127.0.0.1", port)) == 0:
            sys.exit(f"Port {port} is in use. Stop the previous server or change FOLIO_PORT.")
    url = f"http://127.0.0.1:{port}"
    print("Folio will be available at", url, flush=True)
    server = uvicorn.Server(uvicorn.Config("backend.app:app", host="127.0.0.1", port=port))
    def launch():
        while not server.started:
            threading.Event().wait(0.25)
        webbrowser.open(url)
    if not os.getenv("FOLIO_NO_BROWSER"):
        threading.Thread(target=launch, daemon=True).start()
    server.run()
