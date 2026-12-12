"""Render three short, quiet music-box notes for the room. No runtime synthesis."""
from pathlib import Path
import math
import struct
import sys
import wave

web = Path(sys.argv[1]) if len(sys.argv)>1 else Path(__file__).resolve().parents[1]/'mochi_setup/payload/www/heymochi'
rate = 22050
for name, freq in [('glocke-c', 523.251), ('glocke-e', 659.255), ('glocke-g', 783.991)]:
    with wave.open(str(web/'assets/toene'/f'{name}.wav'), 'wb') as sound:
        sound.setparams((1, 2, rate, 0, 'NONE', 'not compressed'))
        for i in range(rate):
            t = i / rate
            env = min(t / .009, 1, (1-t) / .16)
            sample = sum(amp * math.sin(math.tau*freq*harmonic*t) * math.exp(-decay*t)
                         for harmonic, amp, decay in [(1,.56,4.6),(2.005,.17,6),(3.011,.09,9),(4.13,.05,12),(6.12,.03,16)])
            sound.writeframesraw(struct.pack('<h', int(26000 * env * sample)))
