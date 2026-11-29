"""Local WebSocket server receiving events from the Chrome extension."""
import asyncio, json, logging
import websockets

log = logging.getLogger("hor.ws")

class WSServer:
    def __init__(self, host="127.0.0.1", port=8765, on_event=None):
        self.host = host
        self.port = port
        self.on_event = on_event          # async or sync callback(dict)
        self._server = None

    async def _handler(self, ws):
        peer = ws.remote_address
        log.info("client connected %s", peer)
        try:
            async for msg in ws:
                try:
                    data = json.loads(msg)
                except Exception:
                    continue
                if self.on_event:
                    try:
                        res = self.on_event(data)
                        if asyncio.iscoroutine(res):
                            await res
                    except Exception as e:
                        log.exception("on_event error: %s", e)
        except websockets.ConnectionClosed:
            pass
        finally:
            log.info("client disconnected %s", peer)

    async def start(self):
        self._server = await websockets.serve(self._handler, self.host, self.port,
                                              ping_interval=20, ping_timeout=20)
        log.info("WS listening on ws://%s:%d", self.host, self.port)

    async def stop(self):
        if self._server:
            self._server.close()
            await self._server.wait_closed()
