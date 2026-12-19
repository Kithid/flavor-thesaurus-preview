# Flavor Thesaurus

Public editorial web app for foods, aroma compounds, flavor notes, and culinary techniques.

## Run locally

```bash
npm install
npm run build
ADMIN_PASSCODE=your-passcode npm start
```

The app listens on port 3000 by default (`PORT` is respected). SQLite is created automatically and seeded from `data/seed-data.json` when empty. Data lives in `FLAVOR_DATA_DIR`, or `/data` when that directory is writable, otherwise `.data/`.

## Admin

Open `/admin` and sign in with `ADMIN_PASSCODE`. Public browsing does not require sign-in. Write APIs reject unauthenticated requests.

## Design

Visual tokens follow `docs/design-system.md` v1.1, including all 15 root flavor families in `src/lib/families.ts`.
