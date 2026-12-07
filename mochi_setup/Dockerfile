FROM python:3.13-alpine@sha256:9ef1a599f863231c3d91e941389bfdc4a2d6070557243d54df1a4e57015b960e
WORKDIR /opt/heymochi
COPY device.py install.py payload.sha256 ./
COPY payload/ payload/
CMD ["python3", "-B", "install.py", "--config", "/homeassistant"]
