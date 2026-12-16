# WatchSync

Requires Node.js 24+. Run `npm start` in this folder and open http://localhost:3000. No dependency install required. SQLite data persists under `data/`; back up this directory separately from Git. Configure `PORT`, `DB_PATH` and `COOKIE_SECURE=1` behind production HTTPS in `.env`. Never commit credentials.

Stage 1: account registration, scrypt password hashing, expiring cookie sessions, sign-in and sign-out.
