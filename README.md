<div align="center">

# GeoGuide

**Community-driven Interactive Geographic Atlas & Street View Meta Knowledge Base**

[![License: CC BY-NC-SA 4.0](https://img.shields.io/badge/License-CC%20BY--NC--SA%204.0-orange.svg)](https://creativecommons.org/licenses/by-nc-sa/4.0/)
[![Platform](https://img.shields.io/badge/Platform-Vercel-black.svg)](https://vercel.com)
[![Database](https://img.shields.io/badge/Database-Turso%20LibSQL-00ED64.svg)](https://turso.tech)

[**English**](README.md) | [**简体中文**](README_zh.md)

</div>

---

## Overview

**GeoGuide** is an open-source, interactive web atlas designed for **GeoGuessr competitive players, street view navigators, and geography enthusiasts**.

Traditional GeoGuessr study materials rely on static, 100-page Google Docs and low-resolution screenshots. When a guide says *"red soil in northern regions"*, players cannot accurately tell where the boundary starts or how daylight affects identification.

**GeoGuide solves this by bridging the gap between text and coordinates:**
- Every geographic clue (*Meta*) is drawn as an interactive **Polygon boundary** or **Polyline highway**.
- Clicking a region instantly launches a **split-screen interactive 360° Google Street View**, pre-configured with the author's recommended camera heading, pitch, and field of view.

---

## Key Features

- **Interactive World Map & Global 235-Country Coverage**
  - Real-time coverage heatmap showing approved meta counts across countries, automatically ordered by meta count and latest activity.
  - Hover highlights with linked territorial relationships (e.g., Taiwan, Hong Kong, and Macau integrated with China).
  - Click any uncharted country on the map—or search all **235 countries/territories** in `/submit`—to contribute directly; the country unlocks automatically once its first meta is approved.
- **High-Precision Vector Boundaries**
  - **Polygons**: Golden-ratio color palette for biomes, administrative regions, and terrain/soil transitions.
  - **Polylines**: Road and infrastructure metas (bollards, road markings, guardrails).
  - **Dot Collapse**: Automatically collapses small or dense regions into clean pins at low zoom levels.
- **360° Street View with Historical Captures**
  - Embedded Google Street View iframe with immediate initial mount and specific `pano` ID support for historical coverage.
  - Zero Google Maps JavaScript API quota burn while browsing Street View.
- **Zero-Key Out-of-the-Box Experience**
  - Runs **100% out of the box** on OpenStreetMap / CartoDB tiles with no API key required.
  - Adding an optional Google Maps API key enables embedded Street View and the Google Maps basemap toggle.
- **Redesigned Submit Studio & Community Moderation**
  - **Split-Pane Workspace**: Resizable, swappable map/form layout with in-browser polygon/polyline drawing, **KML / GeoJSON import**, popover tag selection, and separate auto-saved drafts for *Specific area* vs. *Whole country/region* scopes.
  - **Auto-Detected Source Attribution**: Paste a link from Plonk It, RMRG, YouTube, Bilibili, Google Docs, Discord, or other sites to automatically recognize and badge the source.
  - **Contextual Entry Points**: Quick `+ Add Meta` scope picker right on `/explore` alongside the country-wide guide star.
  - **Moderation & Community Signals**: Review console (`Pending`, `Approved`, `Rejected`, `Flagged`, `Trash`) with batch review; six independent community reactions (GOAT, Heart, Useful, etc.) and a 25-star **Contributor Constellation**.
- **Contributor Progression & Personalization**
  - **7-Tier Contributor Journey**: Unlock milestone tiers, custom titles, and dual-slot avatar decorations with celebration popups.
  - **Custom Avatars**: In-browser image upload with client-side square cropping and one-click reset to Discord avatar.
- **Study Toolkit & Polished Experience**
  - **Country Scope & Filter Panels**: Switch between current-country focus and global roaming, paired with slide-out tag and contributor filters.
  - **Favorites Toolbar**: Sort by newest/oldest, filter by country with counts, and search by keyword.
  - **Compare Mode**: Side-by-side comparison of two easily confused regions or road clues.
  - **Instant Share Links**: Direct URLs (`/explore?country=...&region=...`) with rich preview cards for fast team debriefs.
  - **Theme & Native UI**: Light/Dark mode toggle, unified native `<dialog>` modals/notifications, and smooth panel transitions.

---

## Architecture & Tech Stack

GeoGuide is intentionally built with a lightweight, ultra-fast tech stack free of heavy frontend frameworks:

- **Frontend**: Vanilla JavaScript (ES6+), [Leaflet.js](https://leafletjs.com/), [Geoman](https://geoman.io/) for geometry drawing, CSS3 Custom Properties.
- **Backend**: Node.js Serverless Functions deployed on [Vercel](https://vercel.com/).
- **Database**: [Turso](https://turso.tech/) (Distributed Edge LibSQL / SQLite).
- **Authentication**: Discord OAuth2 (optional for public logins).
- **AI Translation**: DeepSeek API (for one-click translation of multilingual notes).

---

## Quick Start & Local Setup

### 1. Minimal Static Preview (No API Key Required)

If you only want to explore the UI and map layers, you can run the static site immediately:

```bash
# Clone the repository
git clone https://github.com/LuanJiangXing/geoguide.git
cd geoguide

# Serve the public directory with any static server
npx serve public
# or
python3 -m http.server 8080 --directory public
```

Open `http://localhost:8080` in your browser. All OpenStreetMap base layers and client-side interactions will work immediately.

---

### 2. Full Local Development (With Backend & Street View)

To enable user submissions, backend APIs, and Street View embedding:

#### Step 1: Install Dependencies
```bash
npm install
```

#### Step 2: Configure Environment Variables
Copy the template configuration file:
```bash
cp .env.example .env.local
```

Open `.env.local` and configure your credentials:
```bash
# Google Maps (Optional, for Street View embed)
GOOGLE_MAPS_API_KEY=your_google_maps_api_key_here

# Turso Database (Optional, for submissions and review portal)
TURSO_URL=libsql://your-database-name.turso.io
TURSO_TOKEN=your_turso_auth_token_here

# Admin Password (for /review.html queue)
admin_password=your_secure_password
```

> **Note**: For Google Maps, enable **Maps Embed API** and **Maps JavaScript API** in [Google Cloud Console](https://console.cloud.google.com/). See [`.env.example`](.env.example) for optional Discord OAuth2, super-admin, and DeepSeek translation variables.

#### Step 3: Build & Run
```bash
# Generate public/js/config.js with build secrets
npm run build

# Run local development with Vercel CLI (or static server)
npx vercel dev
```

---

## Contributing

Contributions from the global geography and GeoGuessr community are welcome!
- **Bug reports & Feature requests**: Please open an [Issue](https://github.com/LuanJiangXing/geoguide/issues).
- **Code & Map Data**: Feel free to submit a [Pull Request](https://github.com/LuanJiangXing/geoguide/pulls).

---

## License

This project is licensed under the [Creative Commons Attribution-NonCommercial-ShareAlike 4.0 International (CC BY-NC-SA 4.0)](LICENSE) license.

> **Commercial use is strictly prohibited.** You are free to share and adapt the material for non-commercial purposes only, provided appropriate credit is given and derivative works are released under the same license.
