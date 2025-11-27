Dev instructions

1. Copy `.env.example` to `.env` and fill DB_* values and PORT if needed.
2. Install and run backend:

   npm install
   npm run dev

3. In frontend (top-level `frontend`):

   npm install
   npm start

Note: the frontend `package.json` has a `proxy` set to `http://localhost:5000` for development so calls to `/health` will be forwarded to the backend.
