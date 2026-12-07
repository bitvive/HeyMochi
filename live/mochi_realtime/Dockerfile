FROM python:3.13-alpine
RUN apk add --no-cache openssl && pip install --no-cache-dir aiohttp==3.13.3
WORKDIR /mochi
COPY server.py speech_level.py motion.py .
CMD ["python", "-u", "server.py"]
