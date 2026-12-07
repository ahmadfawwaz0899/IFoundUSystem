# IFoundU Backend

FastAPI REST API for IFoundU: items, keyword search, AI matching (CLIP + Sentence-Transformers), claims and contact sharing.
The API contract the frontend uses is in [`../docs/FRONTEND_AGENT_BRIEF.md`](../docs/FRONTEND_AGENT_BRIEF.md) Section 9.

## Structure

```
backend/
  app/
    main.py          FastAPI app, CORS, routers, /health
    config.py        settings from .env
    db.py            database connection
    models.py        database tables (SQLAlchemy)
    schemas.py       request/response shapes (match the contract)
    serializers.py   rows -> responses, applies privacy rules
    auth.py          verifies the Supabase login token
    images.py        validates, rotates, shrinks uploaded photos
    storage.py       photo storage: local folder or Supabase Storage
    ml/
      embeddings.py  CLIP + Sentence-Transformers (pretrained neural networks)
      scoring.py     match percentage formula (weights, calibration)
      matcher.py     pgvector candidate search + ranking
    routers/         me, items, matching, claims endpoints
  sql/
    001_init.sql     tables, indexes, row level security
    002_supabase.sql Supabase-only: auth link, signup trigger, storage bucket
  tests/
```

## Setup (Windows, PowerShell)

### 1. Virtual environment

Create it **outside OneDrive** so OneDrive does not try to sync thousands of library files:

```powershell
python -m venv C:\Users\User\venvs\ifoundu
C:\Users\User\venvs\ifoundu\Scripts\Activate.ps1
cd backend
pip install -r requirements-dev.txt
```

### 2. AI models (needed for matching, about 1-2 GB download)

```powershell
pip install -r requirements-ml.txt
```

The API runs without these, but `POST /match/image` returns 503 and new items get no embeddings.
The model weights download automatically the first time a match runs.

### 3. Supabase

1. Create a free project at supabase.com.
2. **SQL Editor:** run `sql/001_init.sql`, then `sql/002_supabase.sql`.
3. Copy `.env.example` to `.env` and fill in:
   - `DATABASE_URL`: Project Settings > Database > Connection string > **Session pooler**. Change `postgresql://` to `postgresql+psycopg://`.
   - `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`: Project Settings > API.
   - `SUPABASE_JWT_SECRET`: only if your project uses the legacy JWT secret. Leave empty for the newer signing keys.
4. Give your teammate the **project URL** and **anon (public) key** for the frontend. Never share the service role key.

### 4. Run

```powershell
uvicorn app.main:app --reload
```

- API: http://localhost:8000
- Interactive docs (Swagger): http://localhost:8000/docs
- Health check: http://localhost:8000/health (shows whether the AI models are installed)

### 5. Tests

```powershell
pytest
```

## How matching works

1. When an item is posted, each photo gets a **CLIP image embedding** (512 numbers) and the description gets a **Sentence-Transformers embedding** (384 numbers) plus a **CLIP text embedding**. They are stored in PostgreSQL with **pgvector**.
2. To find matches, pgvector retrieves the nearest candidates by cosine distance (k-nearest neighbours).
3. Each candidate gets a score: image 45%, text 25%, category 10%, location 10%, time 10%. Signals that cannot be computed are skipped and the weights re-scaled. Only scores of 60% or more are returned ("strong" at 80% or more).
4. The weights and calibration ranges are in `app/ml/scoring.py`. Tune them on your own test photos.

## Measuring accuracy (`scripts/evaluate.py`)

### 1. Collect photos

Put them in a folder **outside this repo** (they are personal photos), for example `..\..\IFoundU-dataset`:

```
IFoundU-dataset\
  items.csv
  black_iphone13_ali\
    owner_1.jpg       how the owner would photograph it (clean, at home)
    finder_1.jpg      how a finder would photograph it (other place, angle, lighting)
    finder_2.jpg
```

`items.csv` has one line per item. Write the two descriptions **differently**, the way two different people would:

```
folder,category,owner_description,finder_description
black_iphone13_ali,phone,Black iPhone 13 with clear case and cat sticker,Found a dark Apple phone near the library printers
```

Aim for 50+ items, including look-alikes (several black phones, several black wallets).

**Quick option, photos only:** you can skip the `owner`/`finder` names and even `items.csv`. Put at least 2 photos of the same item in each folder (any file names). The scripts then use the first photo (by name) as the owner's and the rest as the finder's, and skip the category and description tests. Adding `items.csv` later gives the fuller comparison.

### 2. Run

```powershell
python scripts/evaluate.py --dataset ..\..\IFoundU-dataset
```

Optional comparisons:

```powershell
python scripts/evaluate.py --dataset ..\..\IFoundU-dataset --models clip,dinov2
pip install -r requirements-eval.txt
python scripts/evaluate.py --dataset ..\..\IFoundU-dataset --models clip,dinov2 --crop
```

### 3. Read the results

Results are saved in `IFoundU-dataset\eval_results\`:

- `results.md`: comparison table (Top-1, Top-5, Top-5 shown, MRR) and suggested values for `app/ml/scoring.py`.
- `failures.csv`: test photos where the right item was not first. Look at these to see why.
- `results.json`: the same numbers for charts.

Items are split by folder: 30% to **tune** the settings, 70% to **test**. Reported accuracy is on the test items only, with every item in the gallery as a possible wrong answer. Keep it that way so the numbers in your report are honest.

## Training on your photos (`scripts/train_adapter.py`)

CLIP stays frozen. The script trains a small extra layer on top of CLIP's photo embeddings with **contrastive learning**: photos of the same item are pulled together, photos of different items pushed apart. Each photo is also used in several randomly changed versions (crop, flip, rotation, lighting, blur) to get more training examples from few photos.

```powershell
python scripts/train_adapter.py --dataset ..\..\IFoundU-dataset
```

- It uses the same dataset as `evaluate.py`.
- It runs **5-fold cross-validation**: train on 4/5 of the items, test on the 1/5 it has never seen, five times. It prints plain CLIP vs trained accuracy for each fold. Use this table in your report.
- It saves the layer to `backend/models/clip_adapter.npz` **only if it beats plain CLIP** on the held-out items (`--force` saves it anyway).
- The API loads the file automatically on start. `GET /health` shows `"trained_adapter": true`. Delete the file, or set `USE_CLIP_ADAPTER=false`, to go back to plain CLIP.
- Results are saved to `IFoundU-dataset\eval_results\training_results.json`.

`evaluate.py` does not apply the trained layer, because the layer was trained on those same photos.

## Live demo

### Prepare the demo data

1. In the app, sign up **two** accounts: a "Demo Finder" account (owns the found posts) and a second account you scan with. The app never matches your own posts, so scanning with the finder account shows nothing.
2. Post every dataset item as a found item:

```powershell
python scripts/seed_demo.py --dataset ..\..\IFoundU-dataset --owner-email <demo-finder-email>
```

- Running it again skips items already posted. `--reset` removes the earlier demo posts and posts again. `--remove` only removes them.
- Demo posts are marked in `private_details`, so `--reset`/`--remove` never touch real posts.

### Demo mode: show low scores

`POST /match/image` with `show_all=true` returns the top 10 results even below 60%, labelled `"none"`. Use it to show that an unrelated item scores low (e.g. "pencil vs calculator: 14%, not a match"). Without it, the app shows "No matches" for such items.

### On the day

- Scan with **new** photos taken live, not photos from the dataset.
- Try your demo items in the demo room beforehand; lighting changes scores.
- Run everything on your laptop (`localhost`, so the camera works without HTTPS) and keep a phone hotspot for the Supabase connection.
- Record a backup video of a good run.

## Privacy rules (enforced in the API)

- Item and claim responses never include another user's phone number or email.
- `private_details` is only returned to the item's poster.
- A claim is visible only to the poster and the claimer.
- `GET /claims/{id}/contact` works only after the poster approves the claim.
- Row Level Security is enabled on all tables, so the Supabase anon key cannot read them directly.

Known limitation: photos are stored in a public bucket under random file names, so anyone with a photo's exact URL can open it.
