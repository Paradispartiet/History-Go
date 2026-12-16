"""Asset production review only; no place registration or runtime changes."""
import hashlib, io, json, re
from pathlib import Path
from xml.etree import ElementTree as ET
import cairosvg
from PIL import Image, ImageDraw, ImageFont

ROOT=Path("reports/place-production/parkteatret-graphics-review")
ROOT.mkdir(parents=True, exist_ok=True)
stage_raw=Path("reports/place-production/parkteatret-collections-staging-20261215.json").read_bytes()
stage=json.loads(stage_raw)
music=stage["production"]["tracks"]+stage["production"]["releases"]
artists={x["candidateId"]:x["artist"] for x in music}
items=[(x["candidateId"], x["imageCandidate"]["path"], "music") for x in music]
items += [(x["key"],x["path"],"object") for x in stage["technicalObjects"]["illustrationStaging"]]
assert len(items)==32 and len({x[1] for x in items})==32
ns="{http://www.w3.org/2000/svg}"
font_dir=Path("/usr/share/fonts/truetype/liberation2")
if not font_dir.exists():
    font_dir=Path("/usr/share/fonts/truetype/liberation")
rows=[]
thumbs=[]
for key,name,kind in items:
    raw=Path(name).read_bytes()
    svg=ET.fromstring(raw)
    assert svg.tag==ns+"svg" and svg.attrib["viewBox"]=="0 0 900 600",name
    assert not any(e.tag in {ns+"image",ns+"script",ns+"foreignObject"} for e in svg.iter()),name
    assert not any(k.endswith("href") for e in svg.iter() for k in e.attrib),name
    disclosure="Ikke originalomslag" if kind=="music" else "Illustrasjon – ikke fotografi"
    assert disclosure in raw.decode(),name
    if kind=="music":
        artist_nodes=[e for e in svg.iter(ns+"text") if e.attrib.get("y") in {"382","388"}]
        assert len(artist_nodes)==1 and "".join(artist_nodes[0].itertext())==artists[key], (key, "artist credit mismatch")
    png=cairosvg.svg2png(bytestring=raw,output_width=900,output_height=600)
    im=Image.open(io.BytesIO(png)).convert("RGB")
    assert im.size==(900,600)
    # Approximate layout check for direct-positioned text, not a browser assertion.
    overflow=[]
    for e in svg.iter(ns+"text"):
        if "x" not in e.attrib or "font-size" not in e.attrib: continue
        try:
            x=float(e.attrib["x"]); y=float(e.attrib["y"]); size=round(float(e.attrib["font-size"]))
        except ValueError: continue
        label="".join(e.itertext())
        font=ImageFont.truetype(str(font_dir/("LiberationSans-Bold.ttf" if e.attrib.get("font-weight")=="700" else "LiberationSans-Regular.ttf")),size)
        w=font.getlength(label)
        left=x-w/2 if e.attrib.get("text-anchor")=="middle" else x
        if left<0 or left+w>900 or y<0 or y+size*.25>600:
            overflow.append({"text":label,"x":x,"y":y,"estimatedWidth":round(w,1)})
    thumb=im.resize((300,200),Image.Resampling.LANCZOS)
    thumbs.append((key,thumb))
    rows.append({"id":key,"path":name,"kind":kind,"svgSha256":hashlib.sha256(raw).hexdigest(),"pngSha256":hashlib.sha256(png).hexdigest(),"dimensions":[900,600],"rendered":True,"approximateTextOverflow":overflow,"visualApproved":False})
for start in range(0,len(thumbs),8):
    chunk=thumbs[start:start+8]
    sheet=Image.new("RGB",(640, len(range(0,len(chunk),2))*234),"#ffffff")
    draw=ImageDraw.Draw(sheet)
    for i,(key,im) in enumerate(chunk):
        x=10+(i%2)*320; y=10+(i//2)*234
        sheet.paste(im,(x,y))
        draw.text((x,y+203),key,fill="#111111")
    sheet.save(ROOT/f"contact-{start//8+1:02}.jpg",quality=91)
report={"schema":"history_go_parkteatret_graphics_render_review_v1","stagingSha256":hashlib.sha256(stage_raw).hexdigest(),"artistCreditMatchCount":len(artists),"count":len(rows),"renderedCount":sum(r["rendered"] for r in rows),"approximateOverflowCount":sum(bool(r["approximateTextOverflow"]) for r in rows),"visualApprovalCount":0,"runtimeRegistered":False,"scope":"CairoSVG rasterization and approximate Liberation Sans text bounds; actual PlaceCard browser review remains separate.","rows":rows}
(ROOT/"review.json").write_text(json.dumps(report,ensure_ascii=False,indent=2)+"\n")
print(json.dumps({k:v for k,v in report.items() if k!="rows"},ensure_ascii=False))
