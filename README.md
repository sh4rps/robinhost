# Robin Host

Minecraft server hosting panel (like MCServerHost), named **Robin Host**, with India locations (Mumbai, Delhi).

## Features

- Create server: Paper / Vanilla / Fabric, any version, RAM, players, location (India default)
- Auto-install server jar (Paper Fill v3 API, Mojang, Fabric installer)
- Start / Stop / Restart, live console (WebSocket), send commands
- Players online list
- File manager: browse, edit text files, upload, download, new folder, delete
- Built-in plugin installer: search Modrinth plugins and install them into `plugins/` in one click
- Server IP:port shown on dashboard and server page, with copy button
- Dashboard with server stats

## Run

Backend:
```
cd backend
npm install
export JAVA_HOME=/path/to/jdk21
PORT=3000 npm start
```

Frontend (dev):
```
cd frontend
npm install
npm run dev
```

Production: build frontend (`npm run build` in `frontend`), then backend serves `frontend/dist` on port 3000.

## Deploy (public, one click)

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/sh4rps/robinhost)

1. Click the button above (or Render → New → Blueprint → pick `sh4rps/robinhost`).
2. Sign in with GitHub, then **Apply**. Render builds the Docker image (Node + Java 21) and gives a public `https://...onrender.com` URL.
3. Free plan sleeps after idle and has no persistent disk (server data resets on redeploy). For real Minecraft servers, use a paid plan with a disk, or run the Docker image on an India VPS:
   `docker build -t robinhost . && docker run -p 3000:3000 -p 25565-26565:25565-26565 robinhost`

## Notes

- Data is stored in `backend/data` (servers.json + server folders). Set `ROBINHOST_DATA` to change.
- Java 21 is required to run Minecraft 1.21+ servers.
- Location is a label for now; the actual server runs on the host machine.
- Plugin install downloads from Modrinth (modrinth.com). Only Paper/Spigot/Bukkit plugins work; Vanilla has no plugin support.
