"""Bounded repeat CPU profile, no voice or model publication."""
import json
import os
from pathlib import Path
from statistics import median
import time
from unittest.mock import patch

import torch
from chatterbox.mtl_tts import ChatterboxMultilingualTTS
from chatterbox_offline_pilot import SAMPLES


def timed(original, name, totals):
    def call(*args, **kwargs):
        start = time.perf_counter()
        try:
            return original(*args, **kwargs)
        finally:
            totals[name] = totals.get(name, 0.0) + time.perf_counter() - start
    return call


def measure(model, text, count, label):
    torch.set_num_threads(count)
    totals = {}
    torch.manual_seed(42)
    start = time.perf_counter()
    with patch.object(model.t3, "inference", timed(model.t3.inference, "tokens", totals)), \
         patch.object(model.s3gen, "inference", timed(model.s3gen.inference, "decoder", totals)), \
         patch.object(model.watermarker, "apply_watermark", timed(model.watermarker.apply_watermark, "watermark", totals)):
        audio = model.generate(text, language_id="no", cfg_weight=0.5, exaggeration=0.5)
    elapsed = time.perf_counter() - start
    if audio.ndim != 2 or audio.shape[0] != 1 or not audio.numel() or not torch.isfinite(audio).all():
        raise ValueError("Invalid audio output")
    duration = audio.shape[-1] / model.sr
    return {"label": label, "threads": count, "duration_seconds": duration,
            "generation_seconds": elapsed, "real_time_factor": elapsed / duration,
            "approx_words_per_minute": len(text.split()) * 60 / duration,
            "stage_seconds": totals, "other_seconds": max(0.0, elapsed - sum(totals.values())),
            "listening_score": None}


def main():
    available = len(os.sched_getaffinity(0)) if hasattr(os, "sched_getaffinity") else (os.cpu_count() or 1)
    low, high = min(2, available), min(4, available)
    torch.set_num_threads(low)
    torch.set_num_interop_threads(1)
    model = ChatterboxMultilingualTTS.from_local(Path(os.environ["CIVI_MODEL_DIR"]), "cpu", t3_model="v3")
    # Exclude first-use initialization (including the watermark) from
    # steady-state timing. Keep the cold measurement separately.
    warmup = measure(model, SAMPLES["dialog"], low, "cold-warmup")
    order = [low, high, high, low] if low != high else [low, low]
    results = []
    for count in order:
        result = measure(model, SAMPLES["dialog"], count, "steady-dialog")
        results.append(result)
        print(json.dumps(result), flush=True)
    summary = []
    for count in sorted(set(order)):
        group = [r for r in results if r["threads"] == count]
        summary.append({"threads": count, "trials": len(group),
                        "median_generation_seconds": median(r["generation_seconds"] for r in group),
                        "median_real_time_factor": median(r["real_time_factor"] for r in group),
                        "median_stage_seconds": {k: median(r["stage_seconds"][k] for r in group)
                                                 for k in ("tokens", "decoder", "watermark")}})
    best = min(summary, key=lambda row: row["median_real_time_factor"])["threads"]
    # Choice-response latency for one brief segment, not an alternative
    # reading-speed setting. Watermark and full decoding remain enabled.
    short = measure(model, "God morgen. Har du tid til en prat?", best, "short-dialog")
    print(json.dumps({"available_logical_cpus": available, "sample": "dialog", "seed": 42,
                      "sample_rate": model.sr, "cold_warmup": warmup, "order": order,
                      "runs": results, "summary": summary, "short_dialog": short,
                      "limitation": "two steady-state trials per thread count on one runner; no listening or iPad test"},
                     indent=2), flush=True)


if __name__ == "__main__":
    main()
