"""Turn photos and text into embedding vectors with pretrained neural networks.

- CLIP (OpenCLIP ViT-B-32): photos AND short text into the same 512-number space,
  so a photo can be compared with another photo, or with a description.
- Sentence-Transformers (all-MiniLM-L6-v2): descriptions into 384 numbers,
  for description-to-description similarity.

All vectors are L2-normalised, so cosine similarity is just a dot product.
The models are loaded once, on first use (or at startup if PRELOAD_MODELS=true).
If the ML packages are not installed, `is_available()` returns False and the
rest of the API keeps working without matching.
"""

import importlib.util
import logging
import threading

from PIL import Image

from app.config import get_settings

log = logging.getLogger(__name__)

_lock = threading.Lock()
_clip = None  # (model, preprocess, tokenizer)
_text_model = None


class ModelsUnavailable(RuntimeError):
    pass


def is_available() -> bool:
    return all(
        importlib.util.find_spec(name) is not None
        for name in ("torch", "open_clip", "sentence_transformers")
    )


def _require() -> None:
    if not is_available():
        raise ModelsUnavailable(
            "AI matching models are not installed. Run: pip install -r requirements-ml.txt"
        )


def _get_clip():
    global _clip
    _require()
    with _lock:
        if _clip is None:
            import open_clip

            s = get_settings()
            log.info("Loading CLIP %s (%s)...", s.clip_model_name, s.clip_pretrained)
            model, _, preprocess = open_clip.create_model_and_transforms(
                s.clip_model_name, pretrained=s.clip_pretrained
            )
            model.eval()
            tokenizer = open_clip.get_tokenizer(s.clip_model_name)
            _clip = (model, preprocess, tokenizer)
    return _clip


def _get_text_model():
    global _text_model
    _require()
    with _lock:
        if _text_model is None:
            from sentence_transformers import SentenceTransformer

            name = get_settings().text_model_name
            log.info("Loading text model %s...", name)
            _text_model = SentenceTransformer(name, device="cpu")
    return _text_model


def preload() -> None:
    _get_clip()
    _get_text_model()


def embed_images(images: list[Image.Image]) -> list[list[float]]:
    """CLIP image embeddings, one 512-length vector per image."""
    if not images:
        return []
    import torch

    model, preprocess, _ = _get_clip()
    batch = torch.stack([preprocess(img.convert("RGB")) for img in images])
    with torch.no_grad():
        feats = model.encode_image(batch)
        feats = feats / feats.norm(dim=-1, keepdim=True)
    return feats.cpu().numpy().astype("float32").tolist()


def embed_clip_text(text: str) -> list[float]:
    """CLIP text embedding (512). Long text is truncated to CLIP's 77-token limit."""
    import torch

    model, _, tokenizer = _get_clip()
    tokens = tokenizer([text])
    with torch.no_grad():
        feats = model.encode_text(tokens)
        feats = feats / feats.norm(dim=-1, keepdim=True)
    return feats[0].cpu().numpy().astype("float32").tolist()


def embed_text(text: str) -> list[float]:
    """Sentence-Transformers embedding (384) for description similarity."""
    model = _get_text_model()
    vec = model.encode([text], normalize_embeddings=True)[0]
    return vec.astype("float32").tolist()
