"""
Servidor web local y controlador del motor de macros.
Sirve la interfaz gráfica en http://localhost:5050 y expone la API REST.
"""

import os
os.environ["AIOHTTP_NOSENDFILE"] = "1"
import sys
import json
import time
import asyncio
import webbrowser
import threading
import ctypes
from aiohttp import web
from pynput import keyboard, mouse
from pynput._util.win32 import SystemHook
from macro_manager import MacroManager

user32 = ctypes.windll.user32

if getattr(sys, 'frozen', False):
    BUNDLE_DIR = getattr(sys, '_MEIPASS', os.path.dirname(os.path.abspath(sys.executable)))
    EXE_DIR = os.path.dirname(os.path.abspath(sys.executable))
else:
    BUNDLE_DIR = os.path.dirname(os.path.abspath(__file__))
    EXE_DIR = BUNDLE_DIR

STATIC_DIR = os.path.join(BUNDLE_DIR, "static")
MACROS_DATA_DIR = os.environ.get("MAVA_MACRO_DATA_DIR") or EXE_DIR
try:
    probe_path = os.path.join(MACROS_DATA_DIR, ".write_test")
    os.makedirs(MACROS_DATA_DIR, exist_ok=True)
    with open(probe_path, "w", encoding="utf-8"):
        pass
    os.remove(probe_path)
except Exception:
    appdata = os.environ.get("APPDATA") or os.environ.get("LOCALAPPDATA") or os.path.expanduser("~")
    MACROS_DATA_DIR = os.path.join(appdata, "MAVA LoL Coach", "macro-studio")
    try:
        os.makedirs(MACROS_DATA_DIR, exist_ok=True)
    except Exception:
        MACROS_DATA_DIR = EXE_DIR
MACROS_JSON = os.path.join(MACROS_DATA_DIR, "macros.json")
if not os.path.exists(MACROS_JSON) and os.path.exists(os.path.join(BUNDLE_DIR, "macros.json")):
    import shutil
    try:
        shutil.copyfile(os.path.join(BUNDLE_DIR, "macros.json"), MACROS_JSON)
    except Exception:
        MACROS_JSON = os.path.join(BUNDLE_DIR, "macros.json")

manager = MacroManager(MACROS_JSON)

def normalize_key(key) -> str:
    # 1. Si tiene char directo y no es vacío
    if hasattr(key, 'char') and key.char:
        return key.char.lower()
    
    # 2. Si tiene nombre conocido (f1-f12, ctrl, space, etc.)
    if hasattr(key, 'name') and key.name:
        name = key.name.lower()
        if name in ('ctrl_l', 'ctrl_r'):
            return 'ctrl'
        if name in ('shift_l', 'shift_r'):
            return 'shift'
        if name in ('alt_l', 'alt_r'):
            return 'alt'
        if name.startswith('num_'): # num_1 -> 1
            return name[4:]
        return name

    # 3. Si tiene código de tecla virtual (Virtual Key - vk)
    if hasattr(key, 'vk') and key.vk:
        vk = key.vk
        # Teclas de números fila superior '0' (0x30) a '9' (0x39)
        if 0x30 <= vk <= 0x39:
            return chr(vk).lower()
        # Teclas de letras 'A' (0x41) a 'Z' (0x5A)
        if 0x41 <= vk <= 0x5A:
            return chr(vk).lower()
        # Numpad '0' (0x60) a '9' (0x69)
        if 0x60 <= vk <= 0x69:
            return str(vk - 0x60)

    # 4. Fallback de string crudo
    raw = str(key).lower().replace("'", "").replace("key.", "")
    if raw.startswith("<") and raw.endswith(">"):
        inner = raw[1:-1]
        if inner.isdigit():
            v = int(inner)
            if 0x30 <= v <= 0x39:
                return chr(v).lower()
            if 0x60 <= v <= 0x69:
                return str(v - 0x60)
            if 0x41 <= v <= 0x5A:
                return chr(v).lower()
    return raw

def normalize_mouse_button(button) -> str:
    if hasattr(button, 'name'):
        b = button.name.lower()
        if b == 'x1':
            return 'mouse4'
        if b == 'x2':
            return 'mouse5'
        return b
    return str(button).lower()

# Handlers para listeners de pynput (utilizado para la grabadora en vivo)
def on_key_press(key):
    try:
        k = normalize_key(key)
        if manager.is_recording:
            manager.record_event("key_down", k)
    except Exception as e:
        print(f"[server] Error en on_key_press: {e}")

def on_key_release(key):
    try:
        k = normalize_key(key)
        if manager.is_recording:
            manager.record_event("key_up", k)
    except Exception as e:
        print(f"[server] Error en on_key_release: {e}")

def on_mouse_click(x, y, button, pressed):
    try:
        b = normalize_mouse_button(button)
        if manager.is_recording:
            manager.handle_mouse_click(b, pressed)
    except Exception as e:
        print(f"[server] Error en on_mouse_click: {e}")

# Mapeo de teclas virtuales para GetAsyncKeyState y supresión de teclas
VK_MAP = {
    '1': 0x31, '2': 0x32, '3': 0x33, '4': 0x34, '5': 0x35,
    '6': 0x36, '7': 0x37, '8': 0x38, '9': 0x39, '0': 0x30,
    'num0': 0x60, 'num1': 0x61, 'num2': 0x62, 'num3': 0x63, 'num4': 0x64,
    'num5': 0x65, 'num6': 0x66, 'num7': 0x67, 'num8': 0x68, 'num9': 0x69,
    'q': 0x51, 'w': 0x57, 'e': 0x45, 'r': 0x52, 't': 0x54,
    'y': 0x59, 'u': 0x55, 'i': 0x49, 'o': 0x4F, 'p': 0x50,
    'a': 0x41, 's': 0x53, 'd': 0x44, 'f': 0x46, 'g': 0x47,
    'h': 0x48, 'j': 0x4A, 'k': 0x4B, 'l': 0x4C, 'z': 0x5A,
    'x': 0x58, 'c': 0x43, 'v': 0x56, 'b': 0x42, 'n': 0x4E, 'm': 0x4D,
    'f1': 0x70, 'f2': 0x71, 'f3': 0x72, 'f4': 0x73, 'f5': 0x74,
    'f6': 0x75, 'f7': 0x76, 'f8': 0x77, 'f9': 0x78, 'f10': 0x79,
    'f11': 0x7A, 'f12': 0x7B,
    'ctrl': 0x11, 'shift': 0x10, 'alt': 0x12,
    'pause': 0x13, 'esc': 0x1B, 'escape': 0x1B,
    'space': 0x20, 'tab': 0x09, 'enter': 0x0D,
    'mouse4': 0x05, 'mouse5': 0x06
}

def get_vk_for_key(key_str: str) -> int:
    k = str(key_str).lower().strip().replace("'", "").replace("key.", "")
    if k in VK_MAP:
        return VK_MAP[k]
    if len(k) == 1:
        o = ord(k.upper())
        if (0x30 <= o <= 0x39) or (0x41 <= o <= 0x5A):
            return o
    return 0

def win32_event_filter(msg, data):
    """Filtro a bajo nivel de Windows (WH_KEYBOARD_LL).
    BLOQUEA la tecla física original (ej. '1' o 'x') en el kernel de Windows para que
    el juego o sistema reciba ÚNICAMENTE la secuencia del combo (ej. eqr), suprimiendo
    la tecla activadora por completo.
    """
    # Si la tecla fue inyectada por nuestro propio simulador (LLKHF_INJECTED = 0x0001)
    # se permite pasar al juego sin bloquear
    if data.flags & 0x0001:
        return True

    vk = data.vkCode

    # 1. Teclas de activación / desactivación / pánico (F10 o PAUSE)
    panic_vk = get_vk_for_key(manager.panic_key)
    if vk in (0x79, 0x13, panic_vk) and vk > 0:
        if msg in (0x0100, 0x0104):
            manager.toggle_engine()
        raise SystemHook.SuppressException()

    # Si el motor está apagado o estamos grabando en vivo, dejar pasar todo normalmente
    if not manager.engine_enabled or manager.is_recording:
        return True

    # 2. Comprobar si coincide con alguna macro activa
    with manager.lock:
        active_macros = [m for m in manager.macros if m.get("enabled", True)]

    for macro in active_macros:
        trig_key = macro.get("trigger_key", "").lower().strip()
        trig_vk = get_vk_for_key(trig_key)
        if trig_vk == vk and trig_vk > 0:
            if msg in (0x0100, 0x0104):
                manager.handle_key_down(trig_key)
            elif msg in (0x0101, 0x0105):
                manager.handle_key_up(trig_key)

            # BLOQUEAR LA TECLA ORIGINAL:
            # Al lanzar SuppressException(), pynput devuelve 1 en el hook WH_KEYBOARD_LL
            # de Windows, lo que descarta el mensaje en el kernel de Windows y evita
            # que se envíe o escriba la tecla original (ej. '1').
            # El juego o aplicación recibe ÚNICAMENTE el combo (eqr)!
            raise SystemHook.SuppressException()

    return True

# Handlers para listeners de pynput (utilizado para la grabadora en vivo)
def on_key_press(key):
    try:
        k = normalize_key(key)
        if manager.is_recording:
            manager.record_event("key_down", k)
    except Exception as e:
        print(f"[server] Error en on_key_press: {e}")

def on_key_release(key):
    try:
        k = normalize_key(key)
        if manager.is_recording:
            manager.record_event("key_up", k)
    except Exception as e:
        print(f"[server] Error en on_key_release: {e}")

def on_mouse_click(x, y, button, pressed):
    try:
        b = normalize_mouse_button(button)
        if manager.is_recording:
            manager.handle_mouse_click(b, pressed)
    except Exception as e:
        print(f"[server] Error en on_mouse_click: {e}")

# Iniciar listeners de pynput con filtro de supresión de teclas
keyboard_listener = keyboard.Listener(
    on_press=on_key_press,
    on_release=on_key_release,
    win32_event_filter=win32_event_filter
)
keyboard_listener.daemon = True
keyboard_listener.start()

mouse_listener = mouse.Listener(on_click=on_mouse_click)
mouse_listener.daemon = True
mouse_listener.start()

def win32_hotkey_poller():
    """Poller de alta precisión a 100 Hz exclusivamente para teclas de pánico (F10 / Pause).
    Garantiza killswitch instantáneo incluso en situaciones de alta carga.
    Las macros activas son gestionadas y suprimidas en win32_event_filter a nivel de kernel.
    """
    last_pressed = {}
    while True:
        try:
            # Teclas de pánico siempre vigiladas
            panic_keys = {'f10', 'pause'}
            if manager.panic_key:
                panic_keys.add(manager.panic_key.lower().strip())

            for p_key in panic_keys:
                p_vk = get_vk_for_key(p_key)
                if p_vk > 0:
                    is_p_down = bool(user32.GetAsyncKeyState(p_vk) & 0x8000)
                    was_p_down = last_pressed.get(p_key, False)
                    if is_p_down and not was_p_down:
                        last_pressed[p_key] = True
                        manager.handle_key_down(p_key)
                    elif not is_p_down and was_p_down:
                        last_pressed[p_key] = False

            time.sleep(0.01)  # 100 Hz
        except Exception:
            time.sleep(0.05)

poller_thread = threading.Thread(target=win32_hotkey_poller, daemon=True)
poller_thread.start()

# Rutas de la API Web
routes = web.RouteTableDef()

# Diccionario de tipos MIME para servir estáticos limpiamente sin sendfile
MIME_TYPES = {
    '.html': ('text/html', 'utf-8'),
    '.css': ('text/css', 'utf-8'),
    '.js': ('application/javascript', 'utf-8'),
    '.png': ('image/png', None),
    '.jpg': ('image/jpeg', None),
    '.jpeg': ('image/jpeg', None),
    '.ico': ('image/x-icon', None),
    '.svg': ('image/svg+xml', 'utf-8'),
    '.json': ('application/json', 'utf-8')
}

def resolve_static_file(rel_path: str):
    rel = rel_path.lstrip("/\\")
    candidates = [
        os.path.join(STATIC_DIR, rel),
        os.path.join(BUNDLE_DIR, "static", rel),
        os.path.join(EXE_DIR, "static", rel),
        os.path.join(os.path.dirname(os.path.abspath(__file__)), "static", rel)
    ]
    for c in candidates:
        if os.path.isfile(c):
            return c
    return None

@routes.get('/')
async def handle_index(request):
    path = resolve_static_file("index.html")
    if path:
        try:
            with open(path, "rb") as f:
                content = f.read()
            return web.Response(body=content, content_type='text/html', charset='utf-8')
        except Exception as e:
            return web.Response(text=f"Error leyendo index.html: {e}", status=500)
    return web.Response(text="Error: no se encontró index.html", status=404)

@routes.get('/static/{tail:.*}')
async def handle_static_files(request):
    tail = request.match_info['tail']
    path = resolve_static_file(tail)
    if path:
        ext = os.path.splitext(path)[1].lower()
        content_type, charset = MIME_TYPES.get(ext, ('application/octet-stream', None))
        try:
            with open(path, "rb") as f:
                content = f.read()
            if charset:
                return web.Response(body=content, content_type=content_type, charset=charset)
            return web.Response(body=content, content_type=content_type)
        except Exception as e:
            return web.Response(text=str(e), status=500)
    return web.Response(text=f"Recurso no encontrado: {tail}", status=404)

@routes.post('/api/exit')
async def handle_exit(request):
    def _do_exit():
        time.sleep(0.3)
        os._exit(0)
    threading.Thread(target=_do_exit, daemon=True).start()
    return web.json_response({"status": "ok", "message": "Terminando proceso..."})

@routes.get('/api/status')
async def handle_status(request):
    active_count = len([m for m in manager.macros if m.get("enabled", True)])
    return web.json_response({
        "status": "ok",
        "engine_enabled": manager.engine_enabled,
        "panic_key": manager.panic_key,
        "active_macros_count": active_count,
        "total_macros_count": len(manager.macros),
        "is_recording": manager.is_recording,
        "settings": manager.settings
    })

@routes.post('/api/toggle')
async def handle_toggle(request):
    state = manager.toggle_engine()
    return web.json_response({"status": "ok", "engine_enabled": state})

@routes.post('/api/panic')
async def handle_panic(request):
    manager.emergency_stop()
    return web.json_response({"status": "ok", "message": "Emergency stop executed"})

@routes.get('/api/macros')
async def handle_get_macros(request):
    with manager.lock:
        return web.json_response({"status": "ok", "macros": manager.macros})

@routes.post('/api/macros')
async def handle_save_macros(request):
    try:
        data = await request.json()
        macros = data.get("macros", [])
        with manager.lock:
            manager.macros = macros
            manager.save_macros_unlocked()
        manager.add_log(f"Guardadas {len(macros)} macros en la biblioteca.", "success")
        return web.json_response({"status": "ok", "macros": manager.macros})
    except Exception as e:
        return web.json_response({"status": "error", "message": str(e)}, status=400)

@routes.post('/api/macros/create')
async def handle_create_or_update_macro(request):
    try:
        macro = await request.json()
        macro_id = macro.get("id")
        if not macro_id:
            import uuid
            macro_id = f"macro_{uuid.uuid4().hex[:8]}"
            macro["id"] = macro_id

        with manager.lock:
            found = False
            for i, m in enumerate(manager.macros):
                if m.get("id") == macro_id:
                    manager.macros[i] = macro
                    found = True
                    break
            if not found:
                manager.macros.append(macro)
            manager.save_macros_unlocked()

        manager.add_log(f"Macro guardada: {macro.get('name')}", "success")
        return web.json_response({"status": "ok", "macro": macro, "macros": manager.macros})
    except Exception as e:
        return web.json_response({"status": "error", "message": str(e)}, status=400)

@routes.delete('/api/macros/{id}')
async def handle_delete_macro(request):
    macro_id = request.match_info['id']
    with manager.lock:
        manager.macros = [m for m in manager.macros if m.get("id") != macro_id]
        manager.save_macros_unlocked()
    manager.add_log(f"Macro eliminada: {macro_id}", "info")
    return web.json_response({"status": "ok", "macros": manager.macros})

@routes.post('/api/macros/run/{id}')
async def handle_run_macro(request):
    macro_id = request.match_info['id']
    macro = manager.get_macro_by_id(macro_id)
    if not macro:
        return web.json_response({"status": "error", "message": "Macro no encontrada"}, status=404)
    # Reset stop_requested y ejecutar en hilo de fondo
    manager.stop_requested = False
    t = threading.Thread(target=manager.run_macro, args=(macro,), daemon=True)
    t.start()
    return web.json_response({"status": "ok", "message": f"Ejecutando {macro.get('name')}"})

@routes.post('/api/macros/reset')
async def handle_reset_presets(request):
    manager.reset_to_presets()
    return web.json_response({"status": "ok", "macros": manager.macros})

@routes.post('/api/record/start')
async def handle_record_start(request):
    manager.start_recording()
    return web.json_response({"status": "ok", "recording": True})

@routes.post('/api/record/stop')
async def handle_record_stop(request):
    events = manager.stop_recording()
    return web.json_response({"status": "ok", "recording": False, "actions": events})

@routes.get('/api/logs')
async def handle_get_logs(request):
    with manager.lock:
        return web.json_response({
            "status": "ok",
            "logs": list(manager.logs),
            "engine_enabled": manager.engine_enabled,
            "panic_key": manager.panic_key
        })

@routes.post('/api/logs/clear')
async def handle_clear_logs(request):
    with manager.lock:
        manager.logs.clear()
    return web.json_response({"status": "ok"})

@routes.post('/api/settings')
async def handle_update_settings(request):
    try:
        new_settings = await request.json()
        with manager.lock:
            manager.settings.update(new_settings)
            manager.panic_key = manager.settings.get("panic_key", "f10").lower()
            manager.save_macros_unlocked()
        manager.add_log("Configuración actualizada.", "info")
        return web.json_response({"status": "ok", "settings": manager.settings})
    except Exception as e:
        return web.json_response({"status": "error", "message": str(e)}, status=400)

app = web.Application()
app.add_routes(routes)

def find_free_port(start_port=5050):
    import socket
    for p in range(start_port, start_port + 20):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            try:
                s.bind(('127.0.0.1', p))
                return p
            except OSError:
                continue
    return start_port

def start_background_server(port=None):
    if port is None:
        port = find_free_port(5050)
    
    server_loop = asyncio.new_event_loop()
    runner = web.AppRunner(app)

    def _run():
        asyncio.set_event_loop(server_loop)
        server_loop.run_until_complete(runner.setup())
        site = web.TCPSite(runner, '127.0.0.1', port)
        server_loop.run_until_complete(site.start())
        server_loop.run_forever()

    t = threading.Thread(target=_run, daemon=True, name="AiohttpServerThread")
    t.start()
    # Esperar hasta que responda
    time.sleep(0.4)
    return runner, port

if __name__ == '__main__':
    port = find_free_port(5050)
    url = f"http://localhost:{port}"
    print(f"\n=======================================================")
    print(f"  🌪️ TEMPEST // YASUO MACRO STUDIO PARA WINDOWS")
    print(f"=======================================================")
    print(f"  -> Servidor iniciado en: {url}")
    print(f"  -> Atajo de Pánico / Master Toggle: {manager.panic_key.upper()}")
    print(f"  -> Presiona Ctrl+C en esta consola para salir.")
    print(f"=======================================================\n")

    threading.Thread(target=open_browser_delayed, args=(url,), daemon=True).start()
    web.run_app(app, host='127.0.0.1', port=port, print=False)
