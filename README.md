# Stuverse — Student Life OS

A colorful, responsive student dashboard with a React + Vite frontend and an Express + SQLite backend.

## Features
- Student registration, login, password hashing and JWT sessions
- One-click demo account to explore the platform
- Dashboard overview, weekly study chart and progress metrics
- Courses and attendance tracking
- Task planner with priorities and completion
- Notes vault with create, search and delete
- Focus timer with session logging
- Habit tracker with daily check-ins
- Profile settings and responsive mobile navigation
- Persistent SQLite database created automatically in `server/stuverse.db`

## Requirements
- Node.js 18 or newer (Node.js 22 LTS recommended)
- npm

## Run on Windows (VS Code)
1. Open the `stuverse` folder (the folder containing `package.json`).
2. In the terminal, run:

   ```powershell
   npm install
   ```
3. Copy `.env.example` to `.env`. In PowerShell:

   ```powershell
   Copy-Item .env.example .env
   ```

4. Open `.env` and set a long random `JWT_SECRET` value.
5. Start both the backend and frontend:

   ```powershell
   npm run dev
   ```
6. Open `http://localhost:5173`.

The API runs on `http://localhost:4000`. Keep the terminal open while using the app. The `dev` command starts both services together.

## Database compatibility
Stuverse uses `sql.js`, a WebAssembly-based SQLite implementation. It avoids native `node-gyp` compilation, so installing dependencies on Windows does not require Visual Studio C++ Build Tools. Data is saved to `server/stuverse.db` and remains between restarts.

If you previously attempted installation with the older package, remove old dependencies and reinstall:

```powershell
Remove-Item -Recurse -Force node_modules -ErrorAction SilentlyContinue
Remove-Item package-lock.json -ErrorAction SilentlyContinue
npm install
npm run dev
```

## Demo account
On the sign-in screen, choose **Explore with demo account**. Stuverse creates or reuses a local demo profile and seeds sample courses, tasks, notes and habits.

## Production notes
Set a unique, long `JWT_SECRET`, use HTTPS, configure CORS for your deployed frontend, add rate limiting, and serve the built frontend from a production static host or Express static middleware. Never commit `.env` or the SQLite database file.


## Account logout

The signed-in dashboard now shows a **Log out** control in the top bar and in the sidebar. Selecting it opens a confirmation dialog. Confirming clears the local JWT session and returns to the sign-in screen; server-stored account data is retained.
