# FunctionIT

Turn-based, top-down pixel-art C++ coding survival game.

## Offline Local Saves

- **Website / Standalone HTML:** Progress, coins, owned weapons, upgrades, custom functions, hero skin, high scores, and settings save locally in the player's browser (`localStorage`).
- **Installed Desktop App:** Saves automatically to both `localStorage` and a permanent `save.json` file in the OS app-data folder (`%APPDATA%\FunctionIT\save.json` on Windows, `~/Library/Application Support/FunctionIT/save.json` on macOS, `~/.config/FunctionIT/save.json` on Linux). No internet required.

---

## Option 1 — Build the Windows Setup File (`FunctionIT-Setup-1.0.0.exe`)

1. Install **Node.js LTS** from https://nodejs.org/
2. Unzip this project folder.
3. Double-click **`BUILD-SETUP.bat`** (Windows) or run **`./BUILD-SETUP.sh`** (macOS/Linux).
4. Grab your installer from the **`release/`** folder:
   - `FunctionIT-Setup-1.0.0.exe` (Windows installer with Desktop & Start Menu shortcuts)
   - `FunctionIT-Portable-1.0.0.exe` (portable app, no install needed)

---

## Option 2 — Auto-Build `.exe` / `.dmg` / `.AppImage` on GitHub

1. Create a new empty repository on https://github.com/new (for example `functionit-game`).
2. Open a terminal inside this unzipped folder and run:
   ```bash
   git init
   git add .
   git commit -m "FunctionIT v1.0.0"
   git branch -M main
   git remote add origin https://github.com/YOUR_USERNAME/functionit-game.git
   git push -u origin main
   git tag v1.0.0
   git push origin v1.0.0
   ```
3. On GitHub, open the **Actions** tab and wait ~3 minutes.
4. Open the **Releases** tab to download:
   - `FunctionIT-Setup-1.0.0.exe`
   - `FunctionIT-Portable-1.0.0.exe`
   - `FunctionIT-1.0.0-x64.dmg`
   - `FunctionIT-1.0.0-x86_64.AppImage`

---

## Option 3 — Put FunctionIT on Your Website

Upload the contents of `FunctionIT-1.0.0-Website-Bundle.zip` directly to **Netlify Drop**, **Cloudflare Pages**, **Vercel**, or any static web host (`index.html` at the root). Your live web game, `/trailer.html`, cover/banner artwork, and offline `FunctionIT.html` download will work immediately.

## Controls

- `F11` or `Alt + Enter` — Toggle fullscreen (desktop app)
- `Tab` — Accept autocomplete suggestion in the C++ editor
- `Ctrl + Space` — Open autocomplete manually
- `Ctrl + Enter` — Run code
