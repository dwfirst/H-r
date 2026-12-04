"""Streaming anomaly & concept-drift detector."""
import math
from collections import deque

class Analyzer:
    def __init__(self, window=30, alpha=0.2, drift_thresh=0.35, z_thresh=3.0):
        self.window = window
        self.alpha = alpha
        self.drift_thresh = drift_thresh
        self.z_thresh = z_thresh
        self._base_z = z_thresh
        self.reset()

    def reset(self):
        self.hist = deque(maxlen=self.window)   # tuples (scan,storage,net,ai)
        self.ema = [0.0, 0.0, 0.0, 0.0]
        self.ema_var = [1e-3] * 4
        self.long_mean = [0.0] * 4
        self.n = 0

    def _update_ema(self, v):
        for i, x in enumerate(v):
            d = x - self.ema[i]
            self.ema[i] += self.alpha * d
            self.ema_var[i] += self.alpha * (d * d - self.ema_var[i])

    def _z(self, v):
        zs = []
        for i, x in enumerate(v):
            sd = math.sqrt(self.ema_var[i]) + 1e-6
            zs.append(abs(x - self.ema[i]) / sd)
        return max(zs)

    def _cosine(self, a, b):
        na = math.sqrt(sum(x * x for x in a)) + 1e-9
        nb = math.sqrt(sum(x * x for x in b)) + 1e-9
        return sum(x * y for x, y in zip(a, b)) / (na * nb)

    def push(self, v_scan, v_storage, v_net, v_ai):
        v = [v_scan, v_storage, v_net, v_ai]
        z = self._z(v) if self.n > 5 else 0.0
        self._update_ema(v)
        self.n += 1

        # long-term mean = cumulative mean over all seen
        for i in range(4):
            self.long_mean[i] += (v[i] - self.long_mean[i]) / self.n

        # z computed above against pre-update EMA
        # drift = 1 - cos(current, long_mean)
        cos = self._cosine(v, self.long_mean)
        drift = max(0.0, 1.0 - cos)

        status = "IDLE"
        alert = False
        if z > self.z_thresh:
            status = "ALERT"; alert = True
        elif drift > self.drift_thresh:
            status = "DRIFT"; alert = True
        elif z > self.z_thresh * 0.6:
            status = "SCAN"

        self.hist.append(tuple(v))
        return {
            "z": z,
            "drift": drift,
            "status": status,
            "alert": alert,
            "ema": list(self.ema),
        }

    def set_bias(self, mult):
        # mult>1 = more tolerant, mult<1 = stricter
        self.z_thresh = max(1.0, self._base_z / max(0.2, mult))

    def seed(self, vec4):
        """Initialize EMA/long_mean from a global cross-site mean."""
        self.reset()
        for i, x in enumerate(vec4):
            self.ema[i] = x
            self.long_mean[i] = x
        self.n = 1

    def cross_deviation(self, global_vec):
        if not global_vec:
            return 0.0
        cos = self._cosine(self.ema, list(global_vec))
        return max(0.0, 1.0 - cos)

    def smooth_vec(self):
        return list(self.ema)

