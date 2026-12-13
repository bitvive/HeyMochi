"""Build small non-speech references from the bundled room sounds (NumPy, SciPy)."""
from pathlib import Path
import base64
import json
import wave

import numpy as np
from scipy.signal import resample_poly

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'live/mochi_realtime/cues.json'
LAGS = [0, 1, 2, 4, 8, 12, 16, 24, 32, 40, 48]


def reference(x):
    y = x[:len(x)//480*480].reshape(-1, 160, 3).mean(axis=-1)
    rms = np.maximum(np.sqrt(np.mean(y*y, axis=1)), 1)
    features = np.stack([np.mean(y[:, :160-i]*y[:, i:], axis=1)/rms for i in LAGS], axis=-1)
    encoded = np.rint(features/features.max()*127).astype('int8')
    return base64.b64encode(encoded.tobytes()).decode()


cues = {}
for path in sorted((ROOT/'mochi_setup/payload/www/heymochi/assets/toene').glob('*.wav')):
    with wave.open(str(path), 'rb') as sound:
        assert sound.getsampwidth() == 2
        data = np.frombuffer(sound.readframes(sound.getnframes()), dtype='<i2')
        mono = data.reshape(-1, sound.getnchannels()).mean(axis=1)
        pcm = resample_poly(mono, 24000, sound.getframerate())
    cues[path.stem] = [reference(np.pad(pcm, (offset, 480))) for offset in (0, 240)]
OUT.write_text(json.dumps({'lags': LAGS, 'cues': cues}, indent=2)+'\n')
