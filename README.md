# Kassym Music - Lossless Player & AI Karaoke (Self-Hosted)

A cross-platform web application with a premium glassmorphic interface, incorporating advanced audio engine capabilities (crossfading, dynamic radial gradients), live Archive.org search scraping, SQLite-backed library bookmarks, and local DSP-based vocal/instrumental separation (AI Karaoke) + BPM analysis.

---

## 🚀 Getting Started with Docker (Recommended)

To build and run all services and the frontend inside a unified Docker network, execute:

```bash
docker compose up --build
```

Once running:
*   **Web App (Frontend)** is served on: [http://localhost:8080](http://localhost:8080)
*   **User-Library Microservice** is on: `http://localhost:5001`
*   **Scraper-Streaming Microservice** is on: `http://localhost:5002`
*   **AI-Audio Microservice (FastAPI)** is on: `http://localhost:5003`

---

## 🛠️ Running Locally (Without Docker)

Ensure you have **Node.js (v20+)** and **Python (v3.10+)** installed.

### 1. User & Library Microservice
```bash
cd services/user-library
npm install
npm start
```
*Port: 5001. Configures a local SQLite database at `services/user-library/library.db`.*

### 2. Scraper & Streaming Microservice
```bash
cd services/scraper-streaming
npm install
npm start
```
*Port: 5002. Handles Archive.org search queries and proxies audio streams to bypass CORS.*

### 3. AI Audio Microservice
```bash
cd services/ai-audio
pip install -r requirements.txt
python app.py
```
*Port: 5003. Runs FastAPI. Handles local DSP vocal separation and tempo analysis.*

### 4. Frontend Web App
```bash
cd frontend
npm install
npm run dev
```
*Open [http://localhost:5173](http://localhost:5173) in your browser.*

---

## 📖 Key Features & Implementation Details

1.  **Dynamic Radial Blur Background**: The background gradient changes dynamically in real-time according to the active track's cover image color scheme.
2.  **DJ Crossfade**: Uses `Web Audio API`'s `GainNode` with scheduled ramps to execute seamless transitions between songs.
3.  **Local DSP Voice Suppression (Karaoke)**: Separates vocals and instruments directly in the browser using phase cancellation, and leverages the Python FastAPI service's local STFT filter for deeper separation.
4.  **BPM & Audio Wave Visualizer**: Renders an animated spectrum wave on an HTML5 canvas synchronized with the audio using a Web Audio `AnalyserNode`.
5.  **Offline-Ready / No Paid APIs**: All audio processing, database caching, and scraping use local utilities or free open repositories.
