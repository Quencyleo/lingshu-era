FROM python:3.12-alpine

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    LINGSHU_HOST=0.0.0.0 \
    LINGSHU_PORT=8765 \
    LINGSHU_ADMIN_KEY=070710 \
    LINGSHU_ALLOW_PUBLIC_LLM=0

WORKDIR /app

COPY server.py index.html feedback.html ./
COPY css ./css
COPY js ./js

RUN mkdir -p /app/saves/players /app/feedback \
    && adduser -D -H -u 10001 lingshu \
    && chown -R lingshu:lingshu /app

USER lingshu

EXPOSE 8765

HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
  CMD python3 -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8765/api/health', timeout=3)" || exit 1

CMD ["python3", "server.py", "--host", "0.0.0.0", "--port", "8765"]
