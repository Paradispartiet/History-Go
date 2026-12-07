"""Private transient CPU profile of the validated Norwegian Chatterbox model."""
import json
import os
from pathlib import Path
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


def main():
    available = len(os.sched_getaffinity(0)) if hasattr(os, "sched_getaffinity") else (os.cpu_count() or 1)
    counts = sorted(set([min(2, available), min(4, available)]))
    torch.set_num_threads(counts[0])
    torch.set_num_interop_threads(1)
    model = ChatterboxMultilingualTTS.from_local(Path(os.environ["CIVI_MODEL_DIR"]), "cpu", t3_model="v3")
    results = []
    for count in counts:
        torch.set_num_threads(count)
        totals = {}
        torch.manual_seed(42)
        start = time.perf_counter()
        with patch.object(model.t3, "inference", timed(model.t3.inference, "tokens", totals)), \
             patch.object(model.s3gen, "inference", timed(model.s3gen.inference, "decoder", totals)), \
             patch.object(model.watermarker, "apply_watermark", timed(model.watermarker.apply_watermark, "watermark", totals)):
            audio = model.generate(SAMPLES["dialog"], language_id="no", cfg_weight=0.5, exaggeration=0.5)
        elapsed = time.perf_counter() - start
        if audio.ndim != 2 or audio.shape[0] != 1 or not audio.numel() or not torch.isfinite(audio).all():
            raise ValueError("Invalid audio output")
        duration = audio.shape[-1] / model.sr
        results.append({"threads": count, "duration_seconds": duration, "generation_seconds": elapsed,
                        "real_time_factor": elapsed / duration, "approx_words_per_minute": len(SAMPLES["dialog"].split()) * 60 / duration,
                        "stage_seconds": totals, "other_seconds": max(0.0, elapsed - sum(totals.values())),
                        "listening_score": None})
        del audio
    print(json.dumps({"available_logical_cpus": available, "sample": "dialog", "seed": 42,
                      "sample_rate": model.sr, "runs": results,
                      "limitation": "single trial per thread count; warm-up and order effects not controlled"}, indent=2))


if __name__ == "__main__":
    main()
