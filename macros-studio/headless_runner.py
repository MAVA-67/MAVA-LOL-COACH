"""
Headless runner for TEMPEST // Yasuo Macro & Combo Studio embedded inside MAVA LoL Coach.
Starts the aiohttp web UI & hotkey engine without spawning external browser windows.
"""

import argparse
import atexit
import os
import sys


def resolve_default_macro_dir() -> str:
    here = os.path.dirname(os.path.abspath(__file__))
    coach_root = os.path.dirname(here)
    candidates = [
        here if os.path.isfile(os.path.join(here, "server.py")) else "",
        os.path.join(os.path.dirname(coach_root), "Proyectos IA", "lol macors"),
        os.path.join(os.path.dirname(coach_root), "lol macors"),
        r"C:\Users\desia\Desktop\Proyectos\Proyectos IA\lol macors",
    ]
    for candidate in candidates:
        if candidate and os.path.isfile(os.path.join(candidate, "server.py")):
            return candidate
    return here


def main() -> int:
    parser = argparse.ArgumentParser(description="Headless TEMPEST Yasuo Macro Studio runner")
    parser.add_argument("--dir", default="", help="Path to lol macors directory")
    parser.add_argument("--port", type=int, default=5050, help="Preferred HTTP port")
    parser.add_argument("--paused", action="store_true", help="Start with macro execution paused")
    args = parser.parse_args()

    macro_dir = os.path.abspath(args.dir) if args.dir else resolve_default_macro_dir()
    if not os.path.isfile(os.path.join(macro_dir, "server.py")):
        print(f"MISSING_SOURCE:{macro_dir}", file=sys.stderr, flush=True)
        return 2

    if macro_dir not in sys.path:
        sys.path.insert(0, macro_dir)
    os.chdir(macro_dir)

    try:
        import server
        import input_controller
    except ModuleNotFoundError as exc:
        print(f"MISSING_DEPENDENCY:{exc.name}", file=sys.stderr, flush=True)
        return 3
    except Exception as exc:
        print(f"BOOT_ERROR:{exc}", file=sys.stderr, flush=True)
        return 4

    def _cleanup_hooks():
        try:
            input_controller.release_all_keys()
        except Exception:
            pass
        for listener_name in ("keyboard_listener", "mouse_listener"):
            listener = getattr(server, listener_name, None)
            if listener is not None:
                try:
                    listener.stop()
                except Exception:
                    pass

    atexit.register(_cleanup_hooks)

    if args.paused:
        server.manager.engine_enabled = False
        server.manager.add_log("Motor iniciado en pausa desde MAVA LoL Coach (F10 para activar).", "info")

    port = server.find_free_port(args.port)
    print(f"TEMPEST_READY port={port} dir={macro_dir}", flush=True)
    server.web.run_app(server.app, host="127.0.0.1", port=port, print=False)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
