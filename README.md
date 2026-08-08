# Stumble Cups • Tournament Bracket

A small Node.js/Express app that runs a community tournament bracket, in the
same visual style as the tier list site: registration, an auto-generated
bracket (Quarterfinals → Semifinals → Final), result reporting with
**double confirmation** (both the winner and the loser must confirm before a
match closes), and an **Owner Panel** protected by a password.

## How it works

- Anyone can register a player name on the homepage while registrations are open.
- The owner clicks **Generate bracket** once the number of players is a power
  of two (2, 4, 8, 16...). The app randomly seeds the bracket into rounds
  named automatically (Quarterfinals / Semifinals / Final, or Round of 16 if
  there are 16 players).
- After a match, either player clicks the button for who won. This creates a
  **pending result**.
- Both players (using their own name's confirm button) must confirm the
  result. Once both confirmations are in, the match closes and the winner
  automatically advances to the next round's match slot.
- The **owner** can, at any time: delete a player (before or after the
  bracket is generated), force-set a match result (bypassing confirmations),
  reset only the bracket (keeping the registered players), or reset
  everything (players + bracket).
- The owner password is **Ashgoat** by default. You can change it with an
  environment variable (see step 6 below) without touching the code.

## Files

- `public/index.html` — the whole front-end (HTML + CSS + JS), single file.
- `server.js` — the Express server and all the API routes.
- `data.json` — where players and the bracket state are stored. The server
  reads/writes this file; you don't need to edit it by hand.
- `package.json` — dependencies (`express`) and the start script.

## Step-by-step: put this on GitHub and deploy it on Render

### 1. Create a GitHub repository
1. Go to https://github.com and log in.
2. Click the **+** icon (top right) → **New repository**.
3. Give it a name, e.g. `stumble-cups-tournament`.
4. Leave it **Public** or **Private**, your choice. Do **not** initialize it
   with a README (we already have one) — or if GitHub forces one, you'll
   just overwrite it in step 3.
5. Click **Create repository**.

### 2. Get the project files onto your computer
Download/copy these 5 items so they sit in one folder on your computer,
keeping the same structure:
```
stumble-cups-tournament/
├── public/
│   └── index.html
├── README.md
├── data.json
├── package.json
└── server.js
```

### 3. Push the files to GitHub
Open a terminal in that folder and run:
```bash
git init
git add .
git commit -m "Initial tournament bracket app"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/stumble-cups-tournament.git
git push -u origin main
```
(Replace `YOUR_USERNAME` with your actual GitHub username. GitHub will show
you this exact command on the empty repository page too, under
"…or push an existing repository from the command line".)

If you don't want to use the terminal, you can instead:
1. Open your new repository on GitHub.
2. Click **Add file → Upload files**.
3. Drag in `server.js`, `package.json`, `data.json`, `README.md`, and the
   `public` folder (or `public/index.html` — GitHub will recreate the
   folder for you).
4. Click **Commit changes**.

### 4. Create a Render account and a new Web Service
1. Go to https://render.com and sign up / log in (you can sign in directly
   with your GitHub account, which makes step 5 easier).
2. On the Render dashboard, click **New +** → **Web Service**.
3. Choose **Build and deploy from a Git repository**, then connect your
   GitHub account if it isn't connected yet, and select the
   `stumble-cups-tournament` repository.

### 5. Configure the service
On the setup page, fill in:
- **Name**: anything you like, e.g. `stumble-cups-tournament`.
- **Region**: pick the one closest to your players.
- **Branch**: `main`.
- **Runtime**: Node.
- **Build Command**: `npm install`
- **Start Command**: `npm start`
- **Instance Type**: the **Free** plan is enough to try it out.

### 6. (Optional) Change the owner password
By default the password is `Ashgoat`, hardcoded as a fallback in
`server.js`. If you'd rather not keep it in the code:
1. On the Render service page, go to the **Environment** tab.
2. Click **Add Environment Variable**.
3. Key: `OWNER_PASSWORD`, Value: whatever password you want.
4. Save changes — Render will redeploy automatically with the new password.

### 7. Deploy
Click **Create Web Service**. Render will install dependencies, start the
server, and give you a public URL like:
```
https://stumble-cups-tournament.onrender.com
```
Open that URL — that's your live tournament page.

### 8. Updating the site later
Whenever you want to change something:
1. Edit the files locally.
2. `git add .`
3. `git commit -m "describe your change"`
4. `git push`

Render is connected to your GitHub repo, so it will automatically redeploy
every time you push to `main`.

## Notes and limitations

- Data is stored in `data.json` on Render's disk. On the **Free** plan,
  Render's filesystem is **not persistent across deploys/restarts** — if you
  need the tournament data to survive redeploys long-term, consider Render's
  paid persistent disks, or a small database later on. For a single event
  (register → play → done) this is not an issue.
- There is no per-player login: reporting/confirming results is done by
  clicking the button with your own name on it, on the honor system —
  appropriate for a casual community tournament, not a competitive-integrity
  guarantee.
- The owner session token is kept in memory on the server, so logging back
  in as owner will be required if the server restarts.
