# Planify3D AI

Upload photos of architectural floor plans and get an interactive stacked 3D model — rooms, walls, doors, windows, and furniture — powered by Claude AI.

---

## How It Works

1. **Upload** — Add one photo per building floor (ground floor, floor 1, etc.)
2. **Analyze** — Claude Vision reads each floor plan, extracts room polygons, walls, dimensions, and labeled spaces
3. **View** — All floors are stacked into a single interactive 3D model with furniture, switchable per-floor views, and an edit panel for dimensions

---

## Project Structure

```
planify3d-ai/
├── backend/          # Express API — receives images, calls Claude, returns floorplan JSON
└── mobile/           # Expo React Native app — UI, 3D WebView viewer, editor
```

---

## Requirements

| Tool | Version |
|---|---|
| Node.js | 18 or later |
| npm | 9 or later |
| Expo Go app | SDK 54 (install from App Store / Play Store) |
| Anthropic API key | Required for AI analysis |

---

## Setup

### 1. Clone the repo

```bash
git clone <repo-url>
cd planify3d-ai
```

### 2. Backend

```bash
cd backend
npm install
```

Create a `.env` file in `backend/`:

```
ANTHROPIC_API_KEY=sk-ant-...
```

### 3. Mobile

```bash
cd mobile
npm install
```

---

## Running

Both the backend and the mobile app must be running at the same time.

### Start the backend

```bash
cd backend
npm run dev          # development (auto-restarts on file change)
# or
npm run build && npm start   # production build
```

The backend runs on **http://localhost:3001**.

If port 3001 is already in use:

```bash
npm run restart      # kills the old process, rebuilds, and restarts
```

### Start the mobile app

```bash
cd mobile
npm start            # opens Expo Dev Tools in your browser
```

Then:

- **iOS device** — scan the QR code with the Camera app (opens in Expo Go)
- **Android device** — scan the QR code with the Expo Go app
- **iOS Simulator** — press `i` in the terminal
- **Android Emulator** — press `a` in the terminal

> **Physical device requirement**: Your phone and Mac must be on the **same Wi-Fi network**. The app auto-detects the Mac's LAN IP from Expo's Metro bundler — no manual config needed.

---

## Environment Variables

| Variable | Location | Description |
|---|---|---|
| `ANTHROPIC_API_KEY` | `backend/.env` | Your Anthropic API key |

The mobile app has no environment variables — the backend URL is derived automatically from the Expo dev server in development, and set to a production URL constant in `mobile/constants/config.ts` for release builds.

---

## Key npm Scripts

### Backend (`/backend`)

| Script | Description |
|---|---|
| `npm run dev` | Start with ts-node-dev (hot reload) |
| `npm run build` | Compile TypeScript to `dist/` |
| `npm start` | Run compiled build |
| `npm run restart` | Kill port 3001, rebuild, and start |

### Mobile (`/mobile`)

| Script | Description |
|---|---|
| `npm start` | Start Expo dev server |
| `npm run ios` | Start and open iOS Simulator |
| `npm run android` | Start and open Android Emulator |
| `npm run web` | Start in browser (limited functionality) |

---

## Features

- **Multi-floor support** — upload one image per floor; all floors stack automatically with correct height offsets and a concrete slab separator between them
- **AI image validation** — non-floor-plan images are rejected before the full analysis runs
- **Dimension-aware** — labeled dimensions (e.g. `11'3"×11'8"`) are parsed and used exactly; unlabeled rooms use standard size estimates
- **Per-floor visibility** — switch between "All Floors" and individual floor views in the 3D viewer
- **Furniture** — bedrooms, living rooms, kitchens, dining rooms, bathrooms, closets, laundry rooms, and offices each get type-appropriate 3D furniture
- **Edit panel** — adjust ceiling heights per floor and per room, and correct total area values; all changes update the 3D model live
- **3D controls** — rotate (one finger), zoom (pinch), pan (two fingers); ceiling toggle, wireframe toggle, reset camera

---

## Tech Stack

| Layer | Technology |
|---|---|
| Mobile UI | React Native + Expo SDK 54 |
| Navigation | Expo Router 6 |
| 3D Rendering | Three.js r169 inside react-native-webview |
| State | React Context + useReducer |
| Backend | Express + TypeScript |
| AI | Anthropic Claude (claude-opus-4-7 for analysis, claude-haiku-4-5 for validation) |

---

## Troubleshooting

**"Could not reach the server"**
- Make sure the backend is running (`npm run dev` in `/backend`)
- Make sure your phone and Mac are on the same Wi-Fi network
- Check that port 3001 is not blocked by a firewall

**"Not a Floor Plan"**
- The image validation step rejected the photo — upload a top-down architectural floor plan drawing

**"Failed to parse AI response"**
- The AI returned truncated JSON (rare on large floor plans) — the `max_tokens` limit is set to 16 000; if it happens again, check the backend logs for the raw response

**App shows wrong SDK version error**
- Make sure Expo Go on your device is updated to **SDK 54**
- Run `npm install` in `/mobile` to ensure all packages match the bundled versions

**Port 3001 already in use**
```bash
cd backend && npm run restart
```
