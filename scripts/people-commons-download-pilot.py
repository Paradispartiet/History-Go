"""Download an isolated review batch; never edit production data or approve candidates."""
import json
import io
import time
from pathlib import Path
from urllib.parse import urlsplit, urlunsplit
from urllib.request import Request, urlopen
from urllib.error import HTTPError, URLError
from PIL import Image, ImageOps, ImageDraw

ids = {"arvid_nilssen", "dan_fosse", "ernst_diesen", "kari_diesen",
       "lalla_carlsen", "leif_juster", "ola_b_johannessen", "per_kvist",
       "rolv_wesenlund", "willie_hoel"}
alternates = {"arvid_nilssen", "ernst_diesen", "kari_diesen", "willie_hoel"}
out = Path("/tmp/people-commons-review")
out.mkdir(parents=True, exist_ok=True)
candidates = json.loads(Path("data/people/people_image_candidates.json").read_text())
selected = [c for c in candidates if c["personId"] in ids and
            (c.get("rank") == 1 or (c["personId"] in alternates and c.get("rank") == 2))]
allowed = {"CC BY-SA 3.0", "CC BY-SA 4.0", "CC BY 4.0", "Public domain"}
Image.MAX_IMAGE_PIXELS = 100_000_000

def download(url):
    p = urlsplit(url)
    if p.scheme != "https" or p.hostname != "upload.wikimedia.org" or not p.path.startswith("/wikipedia/commons/"):
        raise ValueError("Unexpected image source")
    url = urlunsplit((p.scheme, p.netloc, p.path, "", ""))
    for attempt in range(3):
        try:
            req = Request(url, headers={"User-Agent": "HistoryGoPeopleReview/1.0 (https://github.com/Paradispartiet/History-Go; Wikimedia portrait review)", "Accept": "image/*"})
            with urlopen(req, timeout=60) as response:
                final = urlsplit(response.geturl())
                if final.scheme != "https" or final.hostname != "upload.wikimedia.org":
                    raise ValueError("Unexpected redirect")
                data = response.read(60_000_001)
                if len(data) > 60_000_000:
                    raise ValueError("Original exceeds 60 MB")
                return data
        except (HTTPError, URLError, TimeoutError) as exc:
            if isinstance(exc, HTTPError) and exc.code not in (429, 500, 502, 503, 504):
                raise
            if attempt == 2:
                raise
            time.sleep(10 * (attempt + 1))

manifest = []
tiles = []
for c in selected:
    row = {k: c.get(k) for k in ("personId", "personName", "rank", "commonsPage", "originalImageUrl", "creator", "credit", "license", "licenseUrl", "sourceFile", "identity")}
    try:
        if c.get("license") not in allowed:
            raise ValueError("License not in allowed list")
        data = download(c["originalImageUrl"])
        with Image.open(io.BytesIO(data)) as check:
            check.verify()
        with Image.open(io.BytesIO(data)) as original:
            original_size = original.size
            im = ImageOps.exif_transpose(original).convert("RGB")
            im.thumbnail((1536, 1536), Image.Resampling.LANCZOS)
            filename = f'{c["personId"]}_candidate_{c["rank"]}.webp'
            im.save(out / filename, "WEBP", quality=95, method=6)
            row.update({"status": "downloaded_pending_visual_review", "file": filename, "originalSize": original_size, "outputSize": im.size, "modification": "Resize without enlargement; WebP conversion"})
            tile = Image.new("RGB", (320, 400), "white")
            preview = ImageOps.contain(im, (300, 345))
            tile.paste(preview, ((320-preview.width)//2, 5))
            draw = ImageDraw.Draw(tile)
            draw.text((8, 353), f'{c["personName"]} / {c["rank"]}', fill="black")
            draw.text((8, 370), f'{original_size[0]} x {original_size[1]}', fill="black")
            tiles.append(tile)
        print(f'OK {c["personId"]} candidate {c["rank"]}', flush=True)
    except Exception as exc:
        row.update({"status": "error", "error": str(exc)})
        print(f'ERROR {c["personId"]}: {exc}', flush=True)
    manifest.append(row)
    (out / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2))
    time.sleep(2)
if tiles:
    sheet = Image.new("RGB", (1280, 400*((len(tiles)+3)//4)), "#eeeeee")
    for i, tile in enumerate(tiles):
        sheet.paste(tile, ((i%4)*320, (i//4)*400))
    sheet.save(out / "contact-sheet.png")
print(f"Retrieved {len(tiles)} of {len(selected)} candidates; visual review required.")
if len(tiles) != len(selected):
    raise SystemExit(1)
