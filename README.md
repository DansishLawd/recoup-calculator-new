# Recoupment + Split Waterfall (Master + Publishing)

**What it does:** Calculates master recoupment (budget/advance), post-recoup splits, publishing per-stream royalties with admin fee (e.g., Songtrust 15%), writer splits, and combined totals for artist/label. Color-coded chart shows current vs break-even.

## Run locally
1. Install Node.js 18 (LTS).
2. In Terminal inside this folder:
   ```bash
   npm install
   npm run dev
   ```
3. Open http://localhost:3000

## Deploy (GitHub → Vercel)
1. Push this folder to a GitHub repo.
2. In Vercel: **Add New → Project → Import Git Repository** → Deploy.
3. If needed, set **Node.js Version: 18** in Project Settings → Build & Development.
