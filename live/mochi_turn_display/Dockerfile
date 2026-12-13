FROM python:3.13-alpine
RUN pip install --no-cache-dir noiseprotocol==0.3.1 aiohttp==3.13.3 Pillow==13.0.0
WORKDIR /mochi
COPY server.py house.py animation.py poses.json ./
COPY frames ./frames
COPY web ./web
COPY sprites ./sprites
CMD ["python", "-u", "server.py"]
