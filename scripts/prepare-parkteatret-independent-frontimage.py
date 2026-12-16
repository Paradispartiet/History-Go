"""Stage independent portrait crops from the 2009 original; never activate."""
import hashlib, io, json
from pathlib import Path
from urllib.request import Request, urlopen
from PIL import Image, ImageOps

url = "https://upload.wikimedia.org/wikipedia/commons/1/10/Parkteatret.jpg"
page = "https://commons.wikimedia.org/wiki/File:Parkteatret.jpg"
expected = "5c3dccc25ddaa3f4528f7b85e59d616d29ead4f7"
root = Path("bilder/places/candidates/parkteatret-front-2009")
root.mkdir(parents=True, exist_ok=True)
with urlopen(Request(url, headers={"User-Agent":"HistoryGoImageIntake/1.0 (https://github.com/Paradispartiet/History-Go)"}), timeout=40) as response:
    raw = response.read(16*1024*1024+1)
assert len(raw) <= 16*1024*1024 and hashlib.sha1(raw).hexdigest() == expected
with Image.open(io.BytesIO(raw)) as source:
    source.load()
    assert source.size == (3072,2304)
    original = ImageOps.exif_transpose(source).convert("RGB")
assert original.size == (3072,2304)
variants = []
for name, box in [("facade_center",(640,0,2368,2304)),("facade_entrance",(896,0,2624,2304))]:
    im = original.crop(box).resize((900,1200), Image.Resampling.LANCZOS)
    buf = io.BytesIO()
    im.save(buf,"WEBP",quality=90,method=6)
    data = buf.getvalue()
    target = root / (name+".webp")
    if target.exists() and target.read_bytes()!=data:
        raise ValueError("Existing candidate differs")
    target.write_bytes(data)
    variants.append({"path":str(target),"cropBoxOriginalPixels":list(box),"dimensions":[900,1200],"sha256":hashlib.sha256(data).hexdigest(),"visualApproved":False,"runtimeRegistered":False})
assert len({v["sha256"] for v in variants})==2
manifest = {"schema":"history_go_independent_frontimage_candidates_v1","placeId":"parkteatret","sourcePage":page,"originalUrl":url,"creator":"Jan-Tore Egge","credit":"Jan-Tore Egge / Wikimedia Commons","date":"2009-12-13","license":"CC BY-SA 4.0","licenseUrl":"https://creativecommons.org/licenses/by-sa/4.0/","originalDimensions":[3072,2304],"originalSha1":expected,"originalSha256":hashlib.sha256(raw).hexdigest(),"independentOfHero":True,"derivedFromExistingHero":False,"transformation":"Original JPEG, editorial portrait crop, proportional reduction, WebP quality 90.","variants":variants,"status":"VISUAL_REVIEW_REQUIRED","runtimeRegistered":False}
(root/"provenance.json").write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
print("Two independent portrait candidates generated; no owner binding.")
