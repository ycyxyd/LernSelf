# LernSelf 单容器镜像：网页界面 + API + 内容包 + 单词词库
# 构建（在仓库根目录）：docker build -f deploy/Dockerfile -t lernself .

FROM node:22-alpine AS web
WORKDIR /src/web
COPY web/package.json web/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY web/ ./
RUN npm run build

FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 \
    LERNSELF_DATA_DIR=/data LERNSELF_PACKS_DIR=/app/content/packs LERNSELF_VOCAB_DIR=/app/content/vocab \
    LERNSELF_WEB_DIR=/app/web/dist PORT=8090
WORKDIR /app
COPY server/pyproject.toml server/pyproject.toml
COPY server/lernself server/lernself
RUN pip install --no-cache-dir ./server && useradd --uid 10001 --create-home lernself && mkdir -p /data && chown lernself /data
COPY content/packs content/packs
COPY content/vocab content/vocab
COPY --from=web /src/web/dist web/dist
USER lernself
EXPOSE 8090
VOLUME ["/data"]
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s \
  CMD python -c "import urllib.request,sys; sys.exit(0 if urllib.request.urlopen('http://127.0.0.1:8090/api/health').status==200 else 1)"
CMD ["python", "-m", "lernself"]
