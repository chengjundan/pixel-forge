from __future__ import annotations

import os
import signal
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent


def _get_port() -> str:
    raw = os.getenv("PORT", "8010")
    port = int(raw)
    if port <= 0 or port > 65535:
        raise ValueError("PORT must be between 1 and 65535.")
    return str(port)


def main() -> int:
    port = _get_port()
    processes = [
        subprocess.Popen([sys.executable, "-m", "uvicorn", "main:app", "--host", "0.0.0.0", "--port", port], cwd=ROOT),
        subprocess.Popen([sys.executable, "worker.py"], cwd=ROOT),
    ]

    try:
        while True:
            for process in processes:
                code = process.poll()
                if code is not None:
                    for sibling in processes:
                        if sibling is not process and sibling.poll() is None:
                            sibling.terminate()
                    for sibling in processes:
                        if sibling.poll() is None:
                            sibling.wait(timeout=15)
                    return code
            time.sleep(0.5)
    except KeyboardInterrupt:
        pass
    finally:
        for process in processes:
            if process.poll() is None:
                try:
                    process.send_signal(signal.SIGTERM)
                except Exception:
                    process.terminate()
        for process in processes:
            if process.poll() is None:
                try:
                    process.wait(timeout=15)
                except subprocess.TimeoutExpired:
                    process.kill()
                    process.wait(timeout=5)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
