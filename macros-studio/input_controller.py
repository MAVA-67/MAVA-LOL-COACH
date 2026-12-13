"""
Controlador de entrada de alta precisión para Windows.
Utiliza DirectX ScanCodes a bajo nivel (keybd_event) de forma exclusiva y limpia
para garantizar 1 sola pulsación por evento, sin duplicaciones ni rebotes.
"""

import time
import ctypes
import pynput
from pynput.keyboard import Controller as KeyboardController, Key, KeyCode
from pynput.mouse import Button, Controller as MouseController

user32 = ctypes.windll.user32
_kb = KeyboardController()
_mouse = MouseController()

KEYEVENTF_KEYUP = 0x0002

VK_MAP = {
    '1': 0x31, '2': 0x32, '3': 0x33, '4': 0x34, '5': 0x35,
    '6': 0x36, '7': 0x37, '8': 0x38, '9': 0x39, '0': 0x30,
    'q': 0x51, 'w': 0x57, 'e': 0x45, 'r': 0x52, 't': 0x54,
    'y': 0x59, 'u': 0x55, 'i': 0x49, 'o': 0x4F, 'p': 0x50,
    'a': 0x41, 's': 0x53, 'd': 0x44, 'f': 0x46, 'g': 0x47,
    'h': 0x48, 'j': 0x4A, 'k': 0x4B, 'l': 0x4C, 'z': 0x5A,
    'x': 0x58, 'c': 0x43, 'v': 0x56, 'b': 0x42, 'n': 0x4E, 'm': 0x4D,
    'f1': 0x70, 'f2': 0x71, 'f3': 0x72, 'f4': 0x73, 'f5': 0x74,
    'f6': 0x75, 'f7': 0x76, 'f8': 0x77, 'f9': 0x78, 'f10': 0x79,
    'f11': 0x7A, 'f12': 0x7B,
    'ctrl': 0x11, 'ctrl_l': 0x11, 'ctrl_r': 0x11,
    'shift': 0x10, 'shift_l': 0x10, 'shift_r': 0x10,
    'alt': 0x12, 'alt_l': 0x12, 'alt_r': 0x12,
    'space': 0x20, 'tab': 0x09, 'enter': 0x0D, 'esc': 0x1B,
    'up': 0x26, 'down': 0x28, 'left': 0x25, 'right': 0x27
}

SPECIAL_PYNPUT = {
    'ctrl': Key.ctrl, 'shift': Key.shift, 'alt': Key.alt,
    'space': Key.space, 'enter': Key.enter, 'tab': Key.tab,
    'esc': Key.esc, 'f1': Key.f1, 'f2': Key.f2, 'f3': Key.f3,
    'f4': Key.f4, 'f5': Key.f5, 'f6': Key.f6, 'f7': Key.f7,
    'f8': Key.f8, 'f9': Key.f9, 'f10': Key.f10, 'f11': Key.f11, 'f12': Key.f12
}

def get_vk(key_name: str) -> int:
    k = str(key_name).lower().strip().replace("'", "").replace("key.", "")
    if k in VK_MAP:
        return VK_MAP[k]
    if len(k) == 1:
        o = ord(k.upper())
        if (0x30 <= o <= 0x39) or (0x41 <= o <= 0x5A):
            return o
    return 0

def key_down(key_name: str):
    k = str(key_name).lower().strip().replace("'", "").replace("key.", "")
    vk = get_vk(k)
    if vk > 0:
        scan = user32.MapVirtualKeyA(vk, 0)
        try:
            user32.keybd_event(vk, scan, 0, 0)
            return
        except Exception:
            pass

    # Respaldo solo si keybd_event no aplicó
    try:
        target = SPECIAL_PYNPUT.get(k, k if len(k) == 1 else KeyCode.from_char(k))
        _kb.press(target)
    except Exception:
        pass

def key_up(key_name: str):
    k = str(key_name).lower().strip().replace("'", "").replace("key.", "")
    vk = get_vk(k)
    if vk > 0:
        scan = user32.MapVirtualKeyA(vk, 0)
        try:
            user32.keybd_event(vk, scan, KEYEVENTF_KEYUP, 0)
            return
        except Exception:
            pass

    # Respaldo solo si keybd_event no aplicó
    try:
        target = SPECIAL_PYNPUT.get(k, k if len(k) == 1 else KeyCode.from_char(k))
        _kb.release(target)
    except Exception:
        pass

def key_press(key_name: str, hold_duration: float = 0.015):
    key_down(key_name)
    if hold_duration > 0:
        time.sleep(hold_duration)
    key_up(key_name)

def mouse_down(button: str = 'left'):
    b = button.lower().strip()
    btn = Button.left
    if b in ('right', 'click_der', 'r'):
        btn = Button.right
    elif b in ('middle', 'click_cen', 'm'):
        btn = Button.middle
    elif b in ('x1', 'mouse4'):
        btn = Button.x1
    elif b in ('x2', 'mouse5'):
        btn = Button.x2
    try:
        _mouse.press(btn)
    except Exception:
        pass

def mouse_up(button: str = 'left'):
    b = button.lower().strip()
    btn = Button.left
    if b in ('right', 'click_der', 'r'):
        btn = Button.right
    elif b in ('middle', 'click_cen', 'm'):
        btn = Button.middle
    elif b in ('x1', 'mouse4'):
        btn = Button.x1
    elif b in ('x2', 'mouse5'):
        btn = Button.x2
    try:
        _mouse.release(btn)
    except Exception:
        pass

def mouse_click(button: str = 'left', hold_duration: float = 0.015):
    mouse_down(button)
    if hold_duration > 0:
        time.sleep(hold_duration)
    mouse_up(button)

def release_all_keys():
    """Libera de emergencia cualquier tecla o botón presionado"""
    common = ['q', 'w', 'e', 'r', 'd', 'f', '1', '2', '3', '4', 'ctrl', 'shift', 'alt', 'space', 'a', 'x', 'c', 'v', 't']
    for k in common:
        key_up(k)
    mouse_up('left')
    mouse_up('right')
