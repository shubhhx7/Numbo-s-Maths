"""Optional helper for prepare-assets: writes an .mp3 next to each given .ogg file.

MP3 fallbacks let older iOS Safari versions (which cannot decode Ogg Vorbis) play sound.
Requires: pip install soundfile  (bundles libsndfile with MP3 support)
Usage: python -I scripts/transcode_audio.py file1.ogg file2.ogg ...
"""
import json
import os
import sys

try:
    import soundfile as sf
except ImportError:
    print(json.dumps({"ok": False, "error": "soundfile not installed"}))
    sys.exit(0)

results = {}
for path in sys.argv[1:]:
    if not path.lower().endswith(".ogg") or not os.path.isfile(path):
        continue
    out = path[:-4] + ".mp3"
    try:
        data, rate = sf.read(path, always_2d=False)
        sf.write(out, data, rate, format="MP3", subtype="MPEG_LAYER_III")
        results[path] = os.path.getsize(out)
    except Exception as exc:  # keep going - OGG still works on most browsers
        results[path] = "error: %s" % exc
print(json.dumps({"ok": True, "results": results}))
