#!/usr/bin/env python3
"""Offline-only evaluation of Chatterbox V3, never a production provider."""
import argparse
import importlib.metadata
import importlib.util
import json
import os
from pathlib import Path
import time

REQUIRED = ("ve.pt", "t3_mtl23ls_v3.safetensors", "s3gen.pt",
            "grapheme_mtl_merged_expanded_v1.json", "conds.pt")
SAMPLES = {
    "u": "Ute i gangen står en gul stol. Du snur deg mot døren.",
    "d": "Du hadde en avtale med David. Det var din tur til å rydde bordet.",
    "l": "Lene legger en liten lapp på bordet. Klokka er snart halv elleve.",
    "lukt-a": "Det er en svak lukt i rommet. Du kjenner lukten igjen.",
    "lukt-b": "Det er en svak lokt i rommet. Du kjenner lokten igjen.",
    "melodi": "Kommer du inn et øyeblikk? Det er ikke noe alvorlig. Hva synes du?",
    "dialog": "Kari står ved vinduet. Hun snur seg og sier: «God morgen. Har du tid til en prat?»",
    "valg": "Alternativ A. Du spør hva som har skjedd. Alternativ B. Du ber om å få snakke senere.",
    "tall": "Klokka er 08.45. Du skal møte Mariam på Deichman klokka 12.30. Du har 275 kroner igjen.",
}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--model-dir", required=True, type=Path)
    parser.add_argument("--out", type=Path)
    parser.add_argument("--run", action="store_true", help="Explicitly enable local inference")
    parser.add_argument("--device", choices=("cpu", "cuda", "mps"), default="cpu")
    parser.add_argument("--sample", choices=tuple(SAMPLES) + ("all",), default="dialog")
    parser.add_argument("--profile", choices=("neutral", "dramatic"), default="neutral")
    args = parser.parse_args()
    os.environ["HF_HUB_OFFLINE"] = "1"
    os.environ["TRANSFORMERS_OFFLINE"] = "1"
    missing = [name for name in REQUIRED if not (args.model_dir / name).is_file()
               or (args.model_dir / name).stat().st_size == 0]
    runtime = importlib.util.find_spec("chatterbox") is not None
    print(json.dumps({"missing": missing, "runtime_installed": runtime,
                      "inference_requested": args.run}, ensure_ascii=False))
    if missing or not runtime:
        return 2
    if not args.run:
        return 0
    if args.out is None:
        parser.error("--run requires --out outside the repository")
    output = args.out.resolve()
    repo = Path(__file__).resolve().parents[2]
    if output == repo or repo in output.parents:
        parser.error("output must be outside the repository")
    if output.exists() and (not output.is_dir() or any(output.iterdir())):
        parser.error("output must be a new or empty directory")

    import torch
    import torchaudio
    from chatterbox.mtl_tts import ChatterboxMultilingualTTS
    output.mkdir(parents=True, exist_ok=True)
    t0 = time.perf_counter()
    model = ChatterboxMultilingualTTS.from_local(args.model_dir, args.device, t3_model="v3")
    load_seconds = time.perf_counter() - t0
    cfg, exaggeration = (0.5, 0.5) if args.profile == "neutral" else (0.3, 0.7)
    report = {"model": "Chatterbox Multilingual V3", "language": "no",
              "runtime": importlib.metadata.version("chatterbox-tts"),
              "device": args.device, "profile": args.profile, "load_seconds": load_seconds,
              "cfg_weight": cfg, "exaggeration": exaggeration,
              "rate_control": "not supported by this model API; measured only",
              "sample_rate": model.sr, "samples": []}
    selected = SAMPLES.items() if args.sample == "all" else [(args.sample, SAMPLES[args.sample])]
    for name, text in selected:
        torch.manual_seed(42)
        t0 = time.perf_counter()
        wav = model.generate(text, language_id="no", cfg_weight=cfg, exaggeration=exaggeration)
        elapsed = time.perf_counter() - t0
        wav = wav.detach().cpu()
        if wav.ndim != 2 or wav.shape[0] != 1 or not wav.numel() or not torch.isfinite(wav).all():
            raise ValueError("invalid generated mono audio")
        duration = wav.shape[-1] / model.sr
        torchaudio.save(str(output / (name + ".wav")), wav, model.sr)
        report["samples"].append({"id": name, "text": text, "duration_seconds": duration,
                                  "generation_seconds": elapsed, "real_time_factor": elapsed / duration,
                                  "approx_words_per_minute": len(text.split()) * 60 / duration,
                                  "listening_score": None})
        (output / "report.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
