"""Hor entry point: HUD + WS server + analyzer + memory (qasync)."""
import sys, asyncio, logging, time
import qasync
from PyQt6.QtWidgets import QApplication
from PyQt6.QtCore import QTimer
from hud.overlay import Overlay
from core.ws_server import WSServer
from brain.memory import Memory
from brain.analyzer import Analyzer

logging.basicConfig(level=logging.INFO,
                    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
                    handlers=[logging.FileHandler("hor.log", encoding="utf-8"),
                              logging.StreamHandler()])

app = QApplication(sys.argv)
loop = qasync.QEventLoop(app)
asyncio.set_event_loop(loop)

overlay = Overlay(size=360)
memory = Memory()
analyzer = Analyzer()

_real_seen = {"v": False}
last_domain = {"v": "-"}
_last_popup = {"t": 0.0}

# kind -> which channel it feeds: 0=scan 1=storage 2=net
KIND_CH = {
    "probe": 0, "webgl": 0, "webrtc": 0, "media": 0, "fingerprint": 0,
    "cookie": 1, "storage": 1, "clipboard": 1,
    "fetch": 2, "xhr": 2, "ws": 2, "worker": 2,
    "localhost": 0, "port": 0,
}

# rolling counters per channel (decay over time)
WIN_SEC = 2.0
MAX_RATE = 8.0   # events/sec that maps to 1.0
counts = [0.0, 0.0, 0.0]
last_ts = {"v": time.time()}

def _decay(now):
    dt = now - last_ts["v"]
    if dt <= 0: return
    k = max(0.0, 1.0 - dt / WIN_SEC)
    for i in range(3):
        counts[i] *= k
    last_ts["v"] = now

def event_to_vec(ev):
    now = time.time()
    _decay(now)
    ch = KIND_CH.get(ev.get("type", ""), None)
    if ch is None:
        return (0.2, 0.2, 0.2, 0.5)
    # weight: clip operations cost more
    det = ev.get("detail") or {}
    w = 1.0
    op = det.get("op") if isinstance(det, dict) else None
    if op in ("write", "setItem", "writeText", "removeItem", "clear"):
        w = 1.5
    if ev.get("type") in ("localhost", "port"):
        w = 2.5
    counts[ch] += w
    rate = [min(1.0, c / (MAX_RATE * WIN_SEC)) for c in counts]
    scan, storage, net = rate
    return (scan, storage, net, 0.3)

def on_event(ev):
    now = time.time()
    _real_seen["v"] = True
    domain = ev.get("domain", "-")
    if domain != last_domain["v"]:
        last_domain["v"] = domain
        analyzer.reset()
        gm = memory.global_mean()
        if gm and gm[0] is not None:
            analyzer.seed(gm)
        analyzer.set_bias(memory.feedback_bias(domain))
        memory.upsert_site(domain)
    scan, storage, net, ai = event_to_vec(ev)
    res = analyzer.push(scan, storage, net, ai)
    memory.add_vector(domain, scan, storage, net, ai, raw=ev)
    cross = 0.0
    if analyzer.n > 0 and analyzer.n % 10 == 0:
        gm2 = memory.global_mean_excluding(domain)
        if gm2 and gm2[0] is not None:
            cross = analyzer.cross_deviation(gm2)
    status = res["status"]
    if cross > 0.35 and status == "IDLE":
        status = "CROSS"
    ai_act = min(1.0, 0.2 + res["z"] / analyzer.z_thresh * 0.8)
    overlay.pump(scan, storage, net, ai_act, domain=domain,
                 status=status, drift=max(res["drift"], cross))
    hard_alert = ev.get("type") in ("localhost", "port")
    if (res["alert"] or hard_alert) and not overlay.isVisible():
        if now - _last_popup["t"] > 10.0:
            _last_popup["t"] = now
            logging.info("auto-popup: %s (%s)", domain, ev.get("type"))
            overlay.show_and_raise()

def on_feedback(action):
    memory.add_feedback(last_domain["v"], action)
    analyzer.set_bias(memory.feedback_bias(last_domain["v"]))
    logging.info("feedback %s for %s (bias %.2f)", action,
                 last_domain["v"], analyzer.z_thresh)

overlay._on_feedback_cb = on_feedback
server = WSServer(on_event=on_event)

def sim_tick():
    if _real_seen["v"]:
        return
    import math, random
    t = sim_tick.t = getattr(sim_tick, "t", 0.0) + 1 / 24
    overlay.pump(
        scan=abs(math.sin(t * 0.7)) * (0.3 + 0.5 * random.random()),
        storage=0.2 + 0.6 * abs(math.sin(t * 1.3 + 1)),
        net=abs(math.sin(t * 2.1)) * 0.7 + 0.2 * random.random(),
        ai=0.3 + 0.5 * abs(math.sin(t * 0.9 + 2)),
        domain="example.com",
        status=random.choice(["IDLE", "SCAN", "LEARN", "ALERT"]),
        drift=abs(math.sin(t * 0.4)),
    )
sim_timer = QTimer(); sim_timer.timeout.connect(sim_tick); sim_timer.start(1000 // 24)

async def boot():
    await server.start()

async def shutdown():
    await server.stop()
    memory.close()

app.aboutToQuit.connect(lambda: overlay._tray.setVisible(False))
overlay.show()
loop.create_task(boot())
try:
    loop.run_forever()
finally:
    loop.run_until_complete(shutdown())
