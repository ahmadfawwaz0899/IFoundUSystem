# IFoundU backend image (FastAPI + CLIP + Sentence-Transformers), CPU only.
# The AI model weights are downloaded at build time so the first scan is fast.

FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    HF_HOME=/app/.cache/huggingface

# Non-root user that owns /app
RUN useradd --create-home --uid 1000 appuser && mkdir /app && chown appuser /app
WORKDIR /app

# CPU-only PyTorch first (the default Linux wheel would pull in ~2 GB of CUDA libraries)
RUN pip install torch torchvision --index-url https://download.pytorch.org/whl/cpu
COPY requirements.txt requirements-ml.txt ./
RUN pip install -r requirements.txt -r requirements-ml.txt

USER appuser
COPY --chown=appuser . .

# Download CLIP and MiniLM weights into the image
RUN python -c "from app.ml.embeddings import preload; preload()"

EXPOSE 8000
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--proxy-headers", "--forwarded-allow-ips", "*"]
