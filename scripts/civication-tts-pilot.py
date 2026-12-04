"""Local comparison server for Civication narration. Requires piper-tts 1.8."""
import argparse
import io
import json
import re
import wave
from http.server import BaseHTTPRequestHandler, HTTPServer
from ipaddress import IPv4Address, IPv4Network
from pathlib import Path

from piper import PiperVoice, SynthesisConfig

ROOT = Path(__file__).resolve().parents[1]
SCENES = ROOT / "data/Civication/lifestory/roles/renholder/scenes.json"
SCENE_ID = "rommet_01_melding"
PRIVATE_LAN_NETWORKS = tuple(IPv4Network(cidr) for cidr in ("10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16"))


def synthesize(voice, text):
    output = io.BytesIO()
    with wave.open(output, "wb") as wav:
        voice.synthesize_wav(text, wav, SynthesisConfig(length_scale=1.02))
    return output.getvalue()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("model", type=Path, help="Norwegian Piper ONNX model")
    parser.add_argument("--port", type=int, default=8760)
    parser.add_argument("--export-wav", type=Path, help="Write the Renholder sample and exit")
    parser.add_argument("--lan-ip", type=IPv4Address,
                        help="Optional private IPv4 address of this computer for iPad testing")
    args = parser.parse_args()
    if args.lan_ip and not any(args.lan_ip in network for network in PRIVATE_LAN_NETWORKS):
        parser.error("--lan-ip must be a private IPv4 address on this computer")
    bind_ip = str(args.lan_ip or "127.0.0.1")
    page_origin = f"http://{bind_ip}:{args.port}"
    voice = PiperVoice.load(args.model)
    scenes = json.loads(SCENES.read_text(encoding="utf-8"))["scenes"]
    scene = next(scene for scene in scenes if scene["id"] == SCENE_ID)
    if args.export_wav:
        spoken_text = re.sub(r"\blukt\b", "lokt", scene["tekst"])
        args.export_wav.write_bytes(synthesize(voice, spoken_text))
        return
    page = Path(__file__).with_name("civication-tts-pilot.html").read_bytes()

    class Handler(BaseHTTPRequestHandler):
        app_origin = None if args.lan_ip else "http://127.0.0.1:8000"

        def do_OPTIONS(self):
            if self.path != "/speech" or not self.app_origin or self.headers.get("Origin") != self.app_origin:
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
            if self.app_origin and self.headers.get("Origin") == self.app_origin:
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
            if origin not in (None, self.app_origin, page_origin):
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

            self.send_content(synthesize(voice, text), "audio/wav")

    with HTTPServer((bind_ip, args.port), Handler) as server:
        print(page_origin, flush=True)
        server.serve_forever()


if __name__ == "__main__":
    main()
