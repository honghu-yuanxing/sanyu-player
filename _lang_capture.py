import ctypes, sys, os, time
from ctypes import wintypes
from PIL import ImageGrab
user32 = ctypes.windll.user32
target = None
@ctypes.WINFUNCTYPE(ctypes.c_bool, wintypes.HWND, wintypes.LPARAM)
def cb(hwnd, lp):
    global target
    if user32.IsWindowVisible(hwnd):
        n = user32.GetWindowTextLengthW(hwnd)
        if n:
            buf = ctypes.create_unicode_buffer(n+1)
            user32.GetWindowTextW(hwnd, buf, n+1)
            t = buf.value
            if 'SANYU' in t or '三羽视频' in t:
                rect = wintypes.RECT()
                user32.GetWindowRect(hwnd, ctypes.byref(rect))
                target = (rect.left, rect.top, rect.right, rect.bottom)
                return False
    return True
user32.EnumWindows(cb, 0)
if not target: sys.exit('NOT FOUND')
L,T,R,B = target
user32.SetForegroundWindow(user32.FindWindowW(None, None))  # noop safeguard
win = ImageGrab.grab().crop((L, T, R, B))
out = sys.argv[1]
win.save(out)
print('saved', out, win.size)
