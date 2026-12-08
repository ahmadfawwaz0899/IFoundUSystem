# IFoundU Frontend

React + TypeScript + Vite + Tailwind CSS + shadcn/ui frontend for **IFoundU** (AI-powered Lost and Found).

## Quick start (Mock API mode)

```bash
cd frontend
npm install
cp .env.example .env.local
npm run dev
```

Open `http://localhost:5173`. With `VITE_USE_MOCKS=true` and empty Supabase keys, the app runs against MSW mock data matching the backend API contract, and you can log in with the **Continue as Demo User** button (or any email/password).

## Switching to the real FastAPI backend

Update `frontend/.env.local` (never commit this file):

```env
VITE_API_BASE_URL=http://localhost:8000
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<public-anon-key>
VITE_USE_MOCKS=false
```

> **Security:** Never put the Supabase `service_role` key in the frontend.

## Scripts

- `npm run dev` — start the Vite dev server
- `npm run build` — TypeScript type-check (`tsc -b`) and production build (`vite build`)
- `npm run lint` — run oxlint
- `npm run preview` — preview the production build locally
