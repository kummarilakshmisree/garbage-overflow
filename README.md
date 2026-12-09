# CleanCity Garbage Overflow System

A small Express website for residents to submit garbage overflow reports, track their status, and let municipal staff manage reports.

## Run locally

1. Install Node.js (version 18 or newer).
2. Install dependencies with `npm install`.
3. Copy `.env.example` to `.env` and set a strong, private `JWT_SECRET` and `ADMIN_PASSWORD`. Never commit `.env` or share these credentials.
4. Start the server with `npm start` (or `npm run dev` while developing).
5. Open `http://localhost:3000` in your browser. The admin page is at `http://localhost:3000/admin.html`.

Reports are stored in `data/reports.json` and uploaded images in `uploads/`; both directories are created automatically and excluded from Git. The app uses local file storage, so production hosting needs persistent storage or a database and a persistent upload store.

For deployment, use a Node.js host that supports running an Express server and configure the environment variables in the host's secret/environment settings. Static-only hosting such as GitHub Pages cannot run this backend.
