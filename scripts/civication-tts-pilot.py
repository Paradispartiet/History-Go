"""Local comparison server for Civication narration. Requires piper-tts 1.8."""
import argparse
import io
import json
import wave
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

from piper import PiperVoice, SynthesisConfig

ROOT = Path(__file__).resolve().parents[1]
SCENES = ROOT / "data/Civication/lifestory/roles/renholder/scenes.json"
SCENE_ID = "rommet_01_melding"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("model", type=Path, help="Norwegian Piper ONNX model")
    parser.add_argument("--port", type=int, default=8760)
    args = parser.parse_args()
    voice = PiperVoice.load(args.model)
    scenes = json.loads(SCENES.read_text(encoding="utf-8"))["scenes"]
    scene = next(scene for scene in scenes if scene["id"] == SCENE_ID)
    page = Path(__file__).with_name("civication-tts-pilot.html").read_bytes()

    class Handler(BaseHTTPRequestHandler):
        app_origin = "http://127.0.0.1:8000"

        def do_OPTIONS(self):
            if self.path != "/speech" or self.headers.get("Origin") != self.app_origin:
                self.send_error(403)
                return
            self.send_response(204)
            self.send_header("Access-Control-Allow-Origin", self.app_origin)
            self.send_header("Access-Control-Allow-Methods", "POST")
            self.send_header("Access-Control-Allow-Headers", "Content-Type")
            self.end_headers()

        def send_content(self, data, content_type):
            self.send_response(200)
            self.send_header("Content-Type", content_type)
            self.send_header("Content-Length", str(len(data)))
            self.send_header("Cache-Control", "no-store")
            if self.headers.get("Origin") == self.app_origin:
                self.send_header("Access-Control-Allow-Origin", self.app_origin)
            self.send_header("X-Content-Type-Options", "nosniff")
            self.end_headers()
            self.wfile.write(data)

        def do_GET(self):
            if self.path == "/":
                self.send_content(page, "text/html; charset=utf-8")
            elif self.path == "/scene":
                data = {"title": scene["tittel"], "text": scene["tekst"]}
                self.send_content(json.dumps(data, ensure_ascii=False).encode(), "application/json")
            else:
                self.send_error(404)

        def do_POST(self):
            if self.path != "/speech":
                self.send_error(404)
                return
            origin = self.headers.get("Origin")
            if origin not in (None, self.app_origin, f"http://127.0.0.1:{args.port}"):
                self.send_error(403)
                return
            if self.headers.get_content_type() != "application/json":
                self.send_error(415)
                return
            try:
                size = int(self.headers.get("Content-Length", "0"))
                if not 0 < size <= 4096:
                    raise ValueError()
                payload = json.loads(self.rfile.read(size))
                text = payload["text"]
                if not isinstance(text, str) or not 0 < len(text.strip()) <= 600:
                    raise ValueError()
            except (ValueError, TypeError, KeyError):
                self.send_error(400, "Expected 1-600 characters")
                return

            output = io.BytesIO()
            with wave.open(output, "wb") as wav:
                voice.synthesize_wav(text, wav, SynthesisConfig(length_scale=1.02))
            self.send_content(output.getvalue(), "audio/wav")

    with HTTPServer(("127.0.0.1", args.port), Handler) as server:
        print(f"http://127.0.0.1:{args.port}", flush=True)
        server.serve_forever()


if __name__ == "__main__":
    main()
