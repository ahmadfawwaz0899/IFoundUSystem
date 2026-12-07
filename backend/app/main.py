import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.config import get_settings
from app.ml import embeddings
from app.ml.adapter import get_adapter
from app.routers import claims, items, matching, me

logging.basicConfig(level=logging.INFO)
settings = get_settings()


@asynccontextmanager
async def lifespan(app: FastAPI):
    if settings.preload_models and embeddings.is_available():
        embeddings.preload()
    yield


app = FastAPI(
    title="IFoundU API",
    description="AI-powered Lost and Found. Contract: docs/FRONTEND_AGENT_BRIEF.md Section 9.",
    version="0.1.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(me.router)
app.include_router(items.router)
app.include_router(matching.router)
app.include_router(claims.router)

if settings.storage_backend == "local":
    settings.local_upload_dir.mkdir(parents=True, exist_ok=True)
    app.mount("/uploads", StaticFiles(directory=settings.local_upload_dir), name="uploads")


@app.get("/health", tags=["health"])
def health():
    return {
        "status": "ok",
        "ml_available": embeddings.is_available(),
        "trained_adapter": get_adapter() is not None,
    }
