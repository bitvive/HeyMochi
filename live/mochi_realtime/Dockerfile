FROM python:3.13-alpine
RUN apk add --no-cache openssl && pip install --no-cache-dir aiohttp==3.13.3 webrtcvad-wheels==2.0.14.post1
WORKDIR /mochi
COPY character.py live_pcm.py live_voice.py cues.json listening.py server.py speech_level.py motion.py .
CMD ["python", "-u", "server.py"]
