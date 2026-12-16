# WatchSync

Requires Node.js 24+. Run `npm start` in this folder and open http://localhost:3000. No dependency install required. SQLite data persists under `data/`; back up this directory separately from Git. Configure `PORT`, `DB_PATH` and `COOKIE_SECURE=1` behind production HTTPS in `.env`. Never commit credentials.

Stage 1: account registration, scrypt password hashing, expiring cookie sessions, sign-in and sign-out.

Stage 2: discover and search titles via AniList, TVmaze and optionally TMDB (set TMDB_TOKEN to a read-access token). The catalog caches metadata and starts with six editorial picks. Open a title to track status, episodes, favorites, ratings or spoiler-marked reviews and threaded comments. Drag library rows to rank priorities. Provider links appear only when supplied.

Stage 3: explainable content and collaborative ranking, seven persistent feedback actions, exclusions, feedback history and reset, format-specific compatibility, editable profiles, mutual-follow friendships, direct suggestions, custom/shared/group lists with tiers, and viewing statistics. Two shared rated titles and three tracked viewing signals per member are required for a compatibility percentage. A private profile is omitted from discovery. Undoing feedback does not delete library activity.
