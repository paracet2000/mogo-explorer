# Mongo Explorer

Fast CRUD web UI for a single MongoDB Atlas database (with override support).

## Setup
1. Ensure `.env` contains `MONGODB_URI` and optional `PORT`.
2. Install deps and run:

```bash
npm install
npm run dev
```

Open http://localhost:3000

## Notes
- Database name in the UI overrides the database name embedded in the connection string.
- Filter and sort accept JSON objects.
