"""
Gestor de macros, ejecución de secuencias y grabación en tiempo real.
Diseñado con prevención de rebotes, ejecución limpia 1x y parada de pánico instantánea.
"""

import json
import os
import time
import threading
import random
from typing import List, Dict, Any, Optional
import input_controller

DEFAULT_PRESETS = [
    {
        "id": "yasuo_eq_basic",
        "name": "🌪️ Yasuo EQ Básico (Hasagi Sync)",
        "description": "Sincroniza automáticamente la E con la Q circular perfecta.",
        "category": "Yasuo",
        "enabled": True,
        "trigger_key": "t",
        "mode": "once",
        "jitter_ms": 3,
        "actions": [
            {"type": "key_press", "key": "e", "duration": 15},
            {"type": "delay", "ms": 30},
            {"type": "key_press", "key": "q", "duration": 15}
        ]
    },
    {
        "id": "yasuo_beyblade",
        "name": "⚡ Yasuo Beyblade (EQ + Flash)",
        "description": "E + Q en deslizamiento y Flash al instante para girar en el destino del destello.",
        "category": "Yasuo",
        "enabled": True,
        "trigger_key": "c",
        "mode": "once",
        "jitter_ms": 3,
        "actions": [
            {"type": "key_press", "key": "e", "duration": 15},
            {"type": "delay", "ms": 25},
            {"type": "key_press", "key": "q", "duration": 15},
            {"type": "delay", "ms": 35},
            {"type": "key_press", "key": "f", "duration": 15}
        ]
    },
    {
        "id": "yasuo_airblade",
        "name": "🗡️ Yasuo Airblade (Knockup EQ + R)",
        "description": "Tras levantar al objetivo, desliza con E+Q a un minion/enemigo y transfiere el daño a la R.",
        "category": "Yasuo",
        "enabled": True,
        "trigger_key": "x",
        "mode": "once",
        "jitter_ms": 3,
        "actions": [
            {"type": "key_press", "key": "e", "duration": 15},
            {"type": "delay", "ms": 25},
            {"type": "key_press", "key": "q", "duration": 15},
            {"type": "delay", "ms": 30},
            {"type": "key_press", "key": "r", "duration": 15}
        ]
    },
    {
        "id": "yasuo_keyblade",
        "name": "🌀 Yasuo Keyblade (God Combo)",
        "description": "El combo legendario: Beyblade (EQ+Flash) -> Auto-Ataque -> Airblade (EQ+R).",
        "category": "Yasuo",
        "enabled": False,
        "trigger_key": "v",
        "mode": "once",
        "jitter_ms": 3,
        "actions": [
            {"type": "key_press", "key": "e", "duration": 15},
            {"type": "delay", "ms": 25},
            {"type": "key_press", "key": "q", "duration": 15},
            {"type": "delay", "ms": 35},
            {"type": "key_press", "key": "f", "duration": 15},
            {"type": "delay", "ms": 130},
            {"type": "mouse_click", "button": "right", "duration": 15},
            {"type": "delay", "ms": 220},
            {"type": "key_press", "key": "e", "duration": 15},
            {"type": "delay", "ms": 25},
            {"type": "key_press", "key": "q", "duration": 15},
            {"type": "delay", "ms": 30},
            {"type": "key_press", "key": "r", "duration": 15}
        ]
    },
    {
        "id": "fast_ward_jump",
        "name": "👁️ Fast Ward Jump (Ward + Jump)",
        "description": "Coloca el centinela (tecla 4) y salta instantáneamente (tecla W/E).",
        "category": "Utilidad",
        "enabled": False,
        "trigger_key": "g",
        "mode": "once",
        "jitter_ms": 4,
        "actions": [
            {"type": "key_press", "key": "4", "duration": 15},
            {"type": "delay", "ms": 25},
            {"type": "key_press", "key": "w", "duration": 15}
        ]
    },
    {
        "id": "orbwalk_kiting",
        "name": "🎯 Orbwalk / Kiting (A-Click + Move)",
        "description": "Ataque rápido con movimiento: Ataque hacia objetivo y orden inmediata de reposicionamiento.",
        "category": "Técnica",
        "enabled": False,
        "trigger_key": "z",
        "mode": "once",
        "jitter_ms": 4,
        "actions": [
            {"type": "key_press", "key": "a", "duration": 15},
            {"type": "delay", "ms": 20},
            {"type": "mouse_click", "button": "left", "duration": 15},
            {"type": "delay", "ms": 150},
            {"type": "mouse_click", "button": "right", "duration": 15}
        ]
    },
    {
        "id": "mastery_7_spam",
        "name": "🌟 Spam Maestría 7 & Risa",
        "description": "Muestra la maestría 7 y activa la risa instantáneamente tras una jugada.",
        "category": "Estilo",
        "enabled": False,
        "trigger_key": "f6",
        "mode": "once",
        "jitter_ms": 2,
        "actions": [
            {"type": "key_down", "key": "ctrl"},
            {"type": "key_press", "key": "6", "duration": 15},
            {"type": "key_up", "key": "ctrl"},
            {"type": "delay", "ms": 40},
            {"type": "key_down", "key": "ctrl"},
            {"type": "key_press", "key": "4", "duration": 15},
            {"type": "key_up", "key": "ctrl"}
        ]
    }
]

class MacroManager:
    def __init__(self, data_file: str = "macros.json"):
        self.data_file = data_file
        self.lock = threading.RLock()
        self.engine_enabled = True
        self.panic_key = "f10"
        self.settings = {
            "panic_key": "f10",
            "default_jitter_ms": 3,
            "sound_enabled": True,
            "active_skin": "classic"
        }
        self.macros: List[Dict[str, Any]] = []
        self.logs: List[Dict[str, Any]] = []
        self.active_toggles: Dict[str, bool] = {}
        self.held_triggers: set = set()
        self.stop_requested = False
        self.is_executing_macro = False
        self.last_trigger_times: Dict[str, float] = {}

        # Grabadora en vivo
        self.is_recording = False
        self.recorded_events: List[Dict[str, Any]] = []
        self.record_start_time = 0.0
        self.last_record_event_time = 0.0

        self.load_macros()

    def add_log(self, text: str, log_type: str = "info"):
        timestamp = time.strftime("%H:%M:%S")
        entry = {"timestamp": timestamp, "text": text, "type": log_type}
        with self.lock:
            self.logs.append(entry)
            if len(self.logs) > 80:
                self.logs.pop(0)

    def load_macros(self):
        with self.lock:
            if os.path.exists(self.data_file):
                try:
                    with open(self.data_file, "r", encoding="utf-8") as f:
                        data = json.load(f)
                        self.macros = data.get("macros", DEFAULT_PRESETS)
                        self.settings.update(data.get("settings", {}))
                        self.panic_key = self.settings.get("panic_key", "f10").lower()
                        return
                except Exception as e:
                    print(f"Error cargando {self.data_file}: {e}")
            self.macros = list(DEFAULT_PRESETS)
            self.save_macros_unlocked()

    def save_macros(self):
        with self.lock:
            self.save_macros_unlocked()

    def save_macros_unlocked(self):
        try:
            with open(self.data_file, "w", encoding="utf-8") as f:
                json.dump({
                    "macros": self.macros,
                    "settings": self.settings
                }, f, indent=2, ensure_ascii=False)
        except Exception as e:
            print(f"Error guardando {self.data_file}: {e}")

    def reset_to_presets(self):
        with self.lock:
            self.macros = list(DEFAULT_PRESETS)
            self.save_macros_unlocked()
            self.add_log("Biblioteca de macros reiniciada a presets originales de Yasuo.", "warn")

    def get_macro_by_id(self, macro_id: str) -> Optional[Dict[str, Any]]:
        with self.lock:
            for m in self.macros:
                if m.get("id") == macro_id:
                    return dict(m)
        return None

    def interruptible_sleep(self, duration_sec: float) -> bool:
        """Duerme en intervalos cortos de 4ms. Cancela al instante si se pulsa pánico."""
        end_time = time.time() + duration_sec
        while time.time() < end_time:
            if self.stop_requested or not self.engine_enabled:
                return False
            time.sleep(0.004)
        return True

    def execute_action(self, action: Dict[str, Any], jitter_ms: int = 0) -> bool:
        if self.stop_requested or not self.engine_enabled:
            return False

        action_type = action.get("type", "")
        jitter_sec = (random.uniform(-jitter_ms, jitter_ms) / 1000.0) if jitter_ms > 0 else 0.0

        if action_type == "key_press":
            key = action.get("key", "")
            duration = max(0.010, (action.get("duration", 15) / 1000.0) + jitter_sec)
            input_controller.key_down(key)
            if not self.interruptible_sleep(duration):
                input_controller.key_up(key)
                return False
            input_controller.key_up(key)

        elif action_type == "key_down":
            key = action.get("key", "")
            input_controller.key_down(key)

        elif action_type == "key_up":
            key = action.get("key", "")
            input_controller.key_up(key)

        elif action_type == "mouse_click":
            button = action.get("button", "left")
            duration = max(0.010, (action.get("duration", 15) / 1000.0) + jitter_sec)
            input_controller.mouse_down(button)
            if not self.interruptible_sleep(duration):
                input_controller.mouse_up(button)
                return False
            input_controller.mouse_up(button)

        elif action_type == "mouse_down":
            button = action.get("button", "left")
            input_controller.mouse_down(button)

        elif action_type == "mouse_up":
            button = action.get("button", "left")
            input_controller.mouse_up(button)

        elif action_type == "delay":
            ms = action.get("ms", 10)
            sleep_time = max(0.002, (ms / 1000.0) + jitter_sec)
            if not self.interruptible_sleep(sleep_time):
                return False

        return True

    def run_macro(self, macro: Dict[str, Any]):
        """Ejecuta una macro de forma atómica y sin repeticiones múltiples"""
        self.is_executing_macro = True
        mode = macro.get("mode", "once")
        actions = macro.get("actions", [])
        jitter = macro.get("jitter_ms", self.settings.get("default_jitter_ms", 3))
        name = macro.get("name", "Macro")
        macro_id = macro.get("id", "")

        self.add_log(f"Ejecutando: {name} (Modo: {mode})", "action")

        start_time = time.time()
        try:
            if mode == "once":
                for action in actions:
                    if self.stop_requested or not self.engine_enabled:
                        break
                    if not self.execute_action(action, jitter):
                        break

            elif mode == "hold":
                trigger_key = macro.get("trigger_key", "").lower().strip()
                while trigger_key in self.held_triggers and not self.stop_requested and self.engine_enabled:
                    for action in actions:
                        if trigger_key not in self.held_triggers or self.stop_requested or not self.engine_enabled:
                            break
                        if not self.execute_action(action, jitter):
                            break
                    time.sleep(0.01)

            elif mode == "toggle":
                while self.active_toggles.get(macro_id, False) and not self.stop_requested and self.engine_enabled:
                    for action in actions:
                        if not self.active_toggles.get(macro_id, False) or self.stop_requested or not self.engine_enabled:
                            break
                        if not self.execute_action(action, jitter):
                            break
                    time.sleep(0.01)

            elapsed = int((time.time() - start_time) * 1000)
            if not self.stop_requested and self.engine_enabled:
                self.add_log(f"Completado: {name} en {elapsed}ms", "success")
        except Exception as e:
            self.add_log(f"Error ejecutando {name}: {e}", "error")
        finally:
            self.is_executing_macro = False

    def trigger_macro(self, macro: Dict[str, Any]):
        """Inicia el hilo de ejecución para una macro evitando solapamiento"""
        if not self.engine_enabled or not macro.get("enabled", True):
            return

        # Si ya hay una macro ejecutándose, no solapar otra simultáneamente
        if self.is_executing_macro and macro.get("mode", "once") == "once":
            return

        macro_id = macro.get("id", "")
        mode = macro.get("mode", "once")

        if mode == "toggle":
            with self.lock:
                current = self.active_toggles.get(macro_id, False)
                self.active_toggles[macro_id] = not current
                if not self.active_toggles[macro_id]:
                    self.add_log(f"Toggle detenido para {macro.get('name')}", "info")
                    return

        self.stop_requested = False
        t = threading.Thread(target=self.run_macro, args=(macro,), daemon=True)
        t.start()

    def handle_key_down(self, key_str: str):
        key = key_str.lower().strip()

        # Si está grabando en vivo
        if self.is_recording:
            self.record_event("key_down", key)
            return

        # Activar / Desactivar motor o Pánico (acepta F10, tecla configurada o Pause)
        if key == self.panic_key or key in ('f10', 'pause'):
            self.toggle_engine()
            return

        if not self.engine_enabled:
            return

        # Debounce: ignorar si se pulsó la misma tecla hace menos de 250ms
        now = time.time()
        if now - self.last_trigger_times.get(key, 0.0) < 0.25:
            return
        if self.is_executing_macro:
            return
        self.last_trigger_times[key] = now

        self.held_triggers.add(key)

        # Buscar coincidencia exacta
        with self.lock:
            active_list = [m for m in self.macros if m.get("enabled", True)]

        for macro in active_list:
            trig = macro.get("trigger_key", "").lower().strip()
            if trig == key or (len(trig) > 1 and trig == f"key.{key}"):
                self.add_log(f"⚡ Tecla '[{key.upper()}]' detectada -> Disparando: {macro.get('name')}", "action")
                self.trigger_macro(macro)
                break

    def handle_key_up(self, key_str: str):
        key = key_str.lower().strip()
        if self.is_recording:
            self.record_event("key_up", key)
            return

        if key in self.held_triggers:
            self.held_triggers.remove(key)

    def handle_mouse_click(self, button: str, pressed: bool):
        btn = button.lower().strip()
        if self.is_recording:
            event_type = "mouse_down" if pressed else "mouse_up"
            self.record_event(event_type, btn)
            return

        if pressed:
            now = time.time()
            if now - self.last_trigger_times.get(btn, 0.0) < 0.25:
                return
            self.last_trigger_times[btn] = now

            self.held_triggers.add(btn)
            with self.lock:
                active_list = [m for m in self.macros if m.get("enabled", True)]
            for macro in active_list:
                trig = macro.get("trigger_key", "").lower().strip()
                if trig == btn:
                    self.add_log(f"🖱️ Clic '[{btn}]' detectado -> Disparando: {macro.get('name')}", "action")
                    self.trigger_macro(macro)
                    break
        else:
            if btn in self.held_triggers:
                self.held_triggers.remove(btn)

    def play_toggle_sound(self, enabled: bool):
        if not self.settings.get("sound_enabled", True):
            return
        def _beep():
            try:
                import winsound
                if enabled:
                    winsound.Beep(988, 70)   # Tono agudo doble (Activado)
                    winsound.Beep(1318, 90)
                else:
                    winsound.Beep(700, 70)   # Tono grave doble (Pausado)
                    winsound.Beep(450, 110)
            except Exception:
                pass
        threading.Thread(target=_beep, daemon=True).start()

    def toggle_engine(self) -> bool:
        """Alterna el estado del motor (activar/desactivar con F10) de forma segura y con debounce."""
        with self.lock:
            now = time.time()
            if now - self.last_trigger_times.get("toggle_engine", 0.0) < 0.35:
                return self.engine_enabled
            self.last_trigger_times["toggle_engine"] = now

            self.engine_enabled = not self.engine_enabled
            if not self.engine_enabled:
                self.stop_requested = True
                self.is_executing_macro = False
                self.active_toggles.clear()
                self.held_triggers.clear()
                input_controller.release_all_keys()
                self.add_log(f"🛑 MOTOR DESACTIVADO [{self.panic_key.upper()}]: Todas las macros en pausa.", "warn")
                self.play_toggle_sound(False)
            else:
                self.stop_requested = False
                self.is_executing_macro = False
                self.add_log(f"🟢 MOTOR ACTIVADO [{self.panic_key.upper()}]: Macros listas para combate.", "success")
                self.play_toggle_sound(True)
            return self.engine_enabled

    def emergency_stop(self):
        """Parada de emergencia inmediata (fuerza motor a desactivado)."""
        with self.lock:
            self.engine_enabled = False
            self.stop_requested = True
            self.is_executing_macro = False
            self.active_toggles.clear()
            self.held_triggers.clear()
            input_controller.release_all_keys()
            self.add_log(f"🛑 MODO PÁNICO ACTIVADO [{self.panic_key.upper()}]: Macros detenidas.", "warn")
            self.play_toggle_sound(False)

    # Grabadora en vivo
    def start_recording(self):
        self.is_recording = True
        self.recorded_events = []
        self.record_start_time = time.time()
        self.last_record_event_time = self.record_start_time
        self.add_log("🔴 Grabación iniciada. Presiona teclas o clics...", "warn")

    def record_event(self, event_type: str, item: str):
        now = time.time()
        delta_ms = int((now - self.last_record_event_time) * 1000)
        self.last_record_event_time = now

        if len(self.recorded_events) > 0 and delta_ms > 5:
            self.recorded_events.append({"type": "delay", "ms": min(5000, delta_ms)})

        if event_type in ("key_down", "key_up"):
            self.recorded_events.append({"type": event_type, "key": item})
        elif event_type in ("mouse_down", "mouse_up"):
            self.recorded_events.append({"type": event_type, "button": item})

    def stop_recording(self) -> List[Dict[str, Any]]:
        self.is_recording = False
        self.add_log(f"Grabación finalizada. {len(self.recorded_events)} acciones capturadas.", "success")
        return list(self.recorded_events)
