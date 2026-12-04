"""Hor HUD overlay: frameless 2x2 circular spheres, draggable, tray."""
import math, random
from PyQt6.QtWidgets import (QWidget, QVBoxLayout, QHBoxLayout, QLabel,
                             QPushButton, QGridLayout, QApplication,
                             QSystemTrayIcon, QMenu)
from PyQt6.QtCore import Qt, QTimer, QPointF, QRectF, pyqtSignal
from PyQt6.QtGui import (QPainter, QRadialGradient, QPen, QBrush, QPixmap,
                         QFont, QPainterPath, QColor, QIcon, QAction)

FPS = 24
LILAC = QColor(200, 162, 255)
PURPLE = QColor(157, 78, 221)
ACID = QColor(210, 255, 120)
DARK_LILAC = QColor(74, 30, 110)
WHITE = QColor(240, 240, 245)
GRAY = QColor(170, 170, 180)
BLUE = QColor(90, 170, 255)
GREEN = QColor(120, 240, 150)
CYAN = QColor(90, 230, 220)


def _col(c, a):
    return QColor(c.red(), c.green(), c.blue(), max(0, min(255, int(a))))


def _lerp(c1, c2, t):
    t = max(0.0, min(1.0, t))
    return QColor(int(c1.red() + (c2.red() - c1.red()) * t),
                  int(c1.green() + (c2.green() - c1.green()) * t),
                  int(c1.blue() + (c2.blue() - c1.blue()) * t))


def _thin_font(size):
    f = QFont("Consolas", size)
    f.setWeight(QFont.Weight.Light)
    return f


class Sphere(QWidget):
    def __init__(self, parent=None):
        super().__init__(parent)
        self.setMinimumSize(120, 120)
        self.t = 0.0
        self.value = 0.0
        self._smooth = 0.0

    def tick(self, dt):
        self.t += dt
        self._smooth += (self.value - self._smooth) * min(1.0, dt * 6)

    def paintEvent(self, e):
        p = QPainter(self)
        p.setRenderHint(QPainter.RenderHint.Antialiasing)
        rect = QRectF(self.rect()).adjusted(8, 8, -8, -8)
        rad = min(rect.width(), rect.height()) / 2
        c = rect.center()
        outer = QRectF(c.x() - rad, c.y() - rad, rad * 2, rad * 2)
        inner = outer.adjusted(2.5, 2.5, -2.5, -2.5)

        p.save()
        path = QPainterPath(); path.addEllipse(inner)
        p.setClipPath(path)
        self.paint_content(p, inner)
        p.restore()

        p.setBrush(Qt.BrushStyle.NoBrush)
        p.setPen(QPen(_col(WHITE, 90), 1.0)); p.drawEllipse(outer)
        p.setPen(QPen(_col(QColor(0, 0, 0), 200), 1.2)); p.drawEllipse(inner)
        p.end()

    def paint_content(self, p, circle):
        pass


class ScanSphere(Sphere):
    def paint_content(self, p, circle):
        c = circle.center(); rad = circle.width() / 2
        v = self._smooth
        pulse = 0.5 + 0.5 * math.sin(self.t * 3.0)
        base = _lerp(PURPLE, ACID, v)
        glow = QRadialGradient(c, rad)
        glow.setColorAt(0, _col(base, 70 + 160 * v * pulse))
        glow.setColorAt(1, QColor(0, 0, 0, 0))
        p.setBrush(QBrush(glow)); p.setPen(Qt.PenStyle.NoPen)
        p.drawEllipse(circle)
        for i in range(3):
            k = ((self.t * 0.6 + i / 3) % 1.0)
            rr = rad * k
            p.setPen(QPen(_col(base, 200 * (1 - k) * (0.3 + 0.7 * v)), 1.3))
            p.setBrush(Qt.BrushStyle.NoBrush)
            p.drawEllipse(c, rr, rr)


class StorageSphere(Sphere):
    def __init__(self, parent=None):
        super().__init__(parent)
        self.dots = []

    def tick(self, dt):
        super().tick(dt)
        if random.random() < 0.02 + self._smooth * 0.25:
            self.dots.append([random.random() * math.tau,
                              random.random() ** 0.5,
                              self.t, 1.5 + random.random() * 1.5])
        self.dots = [d for d in self.dots if self.t - d[2] < d[3]]

    def paint_content(self, p, circle):
        c = circle.center(); rad = circle.width() / 2
        p.setPen(QPen(_col(DARK_LILAC, 90), 1)); p.setBrush(Qt.BrushStyle.NoBrush)
        for f in (0.33, 0.66, 1.0):
            p.drawEllipse(c, rad * f, rad * f)
        p.setPen(Qt.PenStyle.NoPen)
        for ang, rf, born, life in self.dots:
            age = (self.t - born) / life
            a = 230 * (1 - age)
            x = c.x() + math.cos(ang) * rad * rf
            y = c.y() + math.sin(ang) * rad * rf
            col = _lerp(DARK_LILAC, LILAC, self._smooth * (1 - age))
            p.setBrush(_col(col, a))
            p.drawEllipse(QPointF(x, y), 2.6, 2.6)


class NetSphere(Sphere):
    def __init__(self, parent=None):
        super().__init__(parent)
        self.hist = [0.0] * 64

    def tick(self, dt):
        super().tick(dt)
        spike = (random.random() - 0.55) * self._smooth
        self.hist.append(max(-1.0, min(1.0, spike)))
        self.hist.pop(0)

    def paint_content(self, p, circle):
        n = len(self.hist)
        step = circle.width() / (n - 1)
        mid = circle.center().y()
        amp = circle.height() * 0.45
        p.setBrush(Qt.BrushStyle.NoBrush)
        for layer, (col, dy, a) in enumerate((
            (CYAN, -4, 120), (GRAY, 4, 120))):
            path = QPainterPath()
            for i, v in enumerate(self.hist):
                x = circle.left() + i * step
                y = mid - v * amp + dy
                path.moveTo(x, y) if i == 0 else path.lineTo(x, y)
            for w, aa in ((4.0, a // 3), (2.0, a // 2), (1.2, 200)):
                p.setPen(QPen(_col(col, aa), w))
                p.drawPath(path)


class GlyphSphere(Sphere):
    GLYPHS = "01 \u0394 \u03a3 \u03a8 \u03a9 < > [ ] { } # @ * + \u2234 \u221e \u2261"
    def __init__(self, parent=None):
        super().__init__(parent)
        self.rows = [self._row(0) for _ in range(9)]
        self._acc = 0.0

    def _row(self, intensity):
        chars = []
        for _ in range(22):
            g = random.choice(self.GLYPHS)
            if intensity > 0.6 and g not in (" ",) and random.random() < intensity - 0.4:
                g = random.choice("01<>[]{}@*+")  # colored ones below
            chars.append(g)
        return "".join(chars)

    def tick(self, dt):
        super().tick(dt)
        self._acc += dt * (2 + self._smooth * 8)
        while self._acc > 1:
            self._acc -= 1
            self.rows.pop(0); self.rows.append(self._row(self._smooth))

    def paint_content(self, p, circle):
        p.setFont(_thin_font(8))
        rh = circle.height() / len(self.rows)
        for i, row in enumerate(self.rows):
            a = 80 + 170 * (i / len(self.rows)) * (0.3 + 0.7 * self._smooth)
            hi = self._smooth > 0.6
            p.setPen(_col(WHITE, a))
            p.drawText(QRectF(circle.left(), circle.top() + i * rh,
                              circle.width(), rh),
                       Qt.AlignmentFlag.AlignHCenter | Qt.AlignmentFlag.AlignVCenter,
                       row)
            if hi:
                # overlay colored glints at random positions
                for _ in range(int(2 + 4 * self._smooth)):
                    x = circle.left() + random.random() * circle.width()
                    y = circle.top() + i * rh + random.random() * rh
                    col = random.choice((BLUE, GREEN))
                    p.setPen(_col(col, a))
                    p.drawText(QPointF(x, y), random.choice("01<>[]{}@*+"))


class TopBar(QWidget):
    feedback = pyqtSignal(str)

    def __init__(self, parent=None):
        super().__init__(parent)
        lay = QHBoxLayout(self); lay.setContentsMargins(12, 4, 8, 4)
        self.brand = QLabel("H\u014dr by Dwane Kimbrough")
        self.status = QLabel("IDLE")
        self.drift = QLabel("0.00")
        for w in (self.brand, self.status, self.drift):
            w.setStyleSheet("color:#F0F0F5;font:11px Consolas;background:transparent;")
            lay.addWidget(w)
        lay.addStretch(1)
        self.allow = QPushButton("ALLOW/LEARN")
        self.block = QPushButton("BLOCK API")
        self.min_btn = QPushButton("-")
        self.close_btn = QPushButton("x")
        for b in (self.allow, self.block, self.min_btn, self.close_btn):
            b.setStyleSheet("color:#F0F0F5;background:rgba(157,78,221,40);"
                            "border:1px solid #9D4EDD;border-radius:8px;"
                            "font:10px Consolas;padding:3px 10px;")
            lay.addWidget(b)
        self.min_btn.setFixedWidth(24)
        self.close_btn.setFixedWidth(24)
        self.allow.clicked.connect(lambda: self.feedback.emit("allow"))
        self.block.clicked.connect(lambda: self.feedback.emit("block"))
        self.setFixedHeight(30)
        self.setAttribute(Qt.WidgetAttribute.WA_TranslucentBackground)
        self._drag = None
        self._win = None

    def set_window(self, w):
        self._win = w
        self.close_btn.clicked.connect(QApplication.instance().quit)
        self.min_btn.clicked.connect(w.hide)

    def update_state(self, domain, status, drift):
        self.status.setText(status)
        self.drift.setText(f"{drift:.2f}")

    def mousePressEvent(self, e):
        if e.button() == Qt.MouseButton.LeftButton and self._win:
            self._drag = e.globalPosition().toPoint() - self._win.frameGeometry().topLeft()
            e.accept()

    def mouseMoveEvent(self, e):
        if self._drag is not None and self._win:
            self._win.move(e.globalPosition().toPoint() - self._drag)
            e.accept()

    def mouseReleaseEvent(self, e):
        self._drag = None


class DomainBar(QWidget):
    def __init__(self, parent=None):
        super().__init__(parent)
        lay = QHBoxLayout(self); lay.setContentsMargins(12, 0, 12, 4)
        self.domain = QLabel("\u2014")
        self.domain.setStyleSheet("color:#F0F0F5;font:11px Consolas;background:transparent;")
        lay.addWidget(self.domain)
        self.setFixedHeight(22)
        self.setAttribute(Qt.WidgetAttribute.WA_TranslucentBackground)

    def set_domain(self, d):
        self.domain.setText(d)


class Overlay(QWidget):
    hotkey_toggle = pyqtSignal()

    def __init__(self, size=360):
        super().__init__(None,
            Qt.WindowType.FramelessWindowHint |
            Qt.WindowType.WindowStaysOnTopHint |
            Qt.WindowType.Tool)
        self.setAttribute(Qt.WidgetAttribute.WA_TranslucentBackground)
        self.resize(size, size + 52)

        root = QVBoxLayout(self); root.setContentsMargins(0, 0, 0, 0); root.setSpacing(0)
        self.topbar = TopBar(); self.topbar.set_window(self)
        self.topbar.feedback.connect(self._on_feedback)
        root.addWidget(self.topbar)
        self.domainbar = DomainBar(); root.addWidget(self.domainbar)

        grid = QGridLayout(); grid.setContentsMargins(6, 4, 6, 6); grid.setSpacing(4)
        self.scan = ScanSphere(); self.storage = StorageSphere()
        self.net = NetSphere(); self.glyph = GlyphSphere()
        titles = [("SCAN / PROBE", self.scan, 0, 0),
                  ("COOKIE / STORAGE", self.storage, 0, 1),
                  ("NET / TRAFFIC", self.net, 1, 0),
                  ("PATTERN / AI", self.glyph, 1, 1)]
        for title, w, r, c in titles:
            box = QWidget(); v = QVBoxLayout(box); v.setContentsMargins(0,0,0,0); v.setSpacing(0)
            v.addWidget(w, 1)
            lbl = QLabel(title); lbl.setAlignment(Qt.AlignmentFlag.AlignHCenter)
            lbl.setStyleSheet("color:#EDE7FA;font:10px Consolas;background:transparent;")
            v.addWidget(lbl)
            grid.addWidget(box, r, c)
        root.addLayout(grid, 1)

        self._spheres = [self.scan, self.storage, self.net, self.glyph]
        self._on_feedback_cb = None
        self._timer = QTimer(self); self._timer.setInterval(int(1000 / FPS))
        self._timer.timeout.connect(self._tick); self._timer.start()

        self._tray = QSystemTrayIcon(self._make_icon(), self)
        self._tray.setToolTip("Hor")
        menu = QMenu()
        menu.addAction(QAction("Show / Hide", self, triggered=self.toggle))
        menu.addAction(QAction("Quit", self, triggered=QApplication.instance().quit))
        self._tray.setContextMenu(menu)
        self._tray.activated.connect(self._tray_click)
        self._tray.show()
        self._hotkey_handle = None
        self._setup_hotkey()

    def _setup_hotkey(self):
        try:
            import keyboard
            self._hotkey_handle = keyboard.add_hotkey(
                'ctrl+shift+h', lambda: self.hotkey_toggle.emit())
            self.hotkey_toggle.connect(self.toggle)
        except Exception:
            self._hotkey_handle = None

    def _on_feedback(self, action):
        if self._on_feedback_cb:
            self._on_feedback_cb(action)

    def _make_icon(self):
        pm = QPixmap(32, 32); pm.fill(Qt.GlobalColor.transparent)
        p = QPainter(pm); p.setRenderHint(QPainter.RenderHint.Antialiasing)
        p.setBrush(LILAC); p.setPen(Qt.PenStyle.NoPen)
        p.drawEllipse(6, 6, 20, 20); p.end()
        return QIcon(pm)

    def toggle(self):
        if self.isVisible(): self.hide()
        else: self.show_and_raise()

    def show_and_raise(self):
        self.show(); self.raise_(); self.activateWindow()

    def _tray_click(self, reason):
        if reason == QSystemTrayIcon.ActivationReason.Trigger:
            self.toggle()

    def keyPressEvent(self, e):
        if e.key() == Qt.Key.Key_Escape:
            self.hide()
        elif e.key() == Qt.Key.Key_Q and (e.modifiers() & Qt.KeyboardModifier.ControlModifier):
            QApplication.instance().quit()

    def mouseDoubleClickEvent(self, e):
        self.hide()

    def hideEvent(self, e):
        self._timer.stop()
        super().hideEvent(e)

    def showEvent(self, e):
        if not self._timer.isActive():
            self._timer.start()
        super().showEvent(e)

    def _tick(self):
        dt = 1.0 / FPS
        for s in self._spheres:
            s.tick(dt); s.update()

    def pump(self, scan=0.0, storage=0.0, net=0.0, ai=0.0,
             domain="\u2014", status="IDLE", drift=0.0):
        self.scan.value = scan; self.storage.value = storage
        self.net.value = net; self.glyph.value = ai
        self.topbar.update_state(domain, status, drift)
        self.domainbar.set_domain(domain)

    def paintEvent(self, e):
        p = QPainter(self); p.setRenderHint(QPainter.RenderHint.Antialiasing)
        p.setBrush(QColor(10, 6, 20, 200)); p.setPen(QPen(_col(PURPLE, 180), 1))
        p.drawRoundedRect(QRectF(self.rect()).adjusted(1, 1, -1, -1), 10, 10)
        p.end()
