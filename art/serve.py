"""Opens the sculpture. In the browser console, render(0) to render(3) save the four pictures next to this file."""
import http.server
import pathlib

HERE = pathlib.Path(__file__).parent
SAVE = {f"/save/tooth-{name}.webp": HERE / f"tooth-{name}.webp" for name in ("healthy", "stained", "xray", "hole")}


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(HERE), **kwargs)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, *args):
        pass

    def do_POST(self):
        target = SAVE.get(self.path)
        if not target:
            self.send_error(404)
            return
        target.write_bytes(self.rfile.read(int(self.headers["Content-Length"])))
        self.send_response(204)
        self.end_headers()


if __name__ == "__main__":
    print("http://127.0.0.1:8003/tooth.html")
    http.server.ThreadingHTTPServer(("127.0.0.1", 8003), Handler).serve_forever()
