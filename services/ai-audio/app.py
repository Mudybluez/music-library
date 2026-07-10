import os
import shutil
import urllib.request
import uuid
import numpy as np
import librosa
import soundfile as sf
from fastapi import FastAPI, UploadFile, File, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pathlib import Path

app = FastAPI(title="AI Audio Processing Microservice")

# Enable CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Setup directories
BASE_DIR = Path(__file__).resolve().parent
STATIC_DIR = BASE_DIR / "static"
STATIC_DIR.mkdir(exist_ok=True)
UPLOAD_DIR = BASE_DIR / "uploads"
UPLOAD_DIR.mkdir(exist_ok=True)

# Mount static folder so generated files can be downloaded
app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")

def download_file(url: str, dest_path: Path):
    """Utility to download a file from a URL to a local destination."""
    try:
        # Some URLs might require a User-Agent to avoid 403 Forbidden
        req = urllib.request.Request(
            url,
            headers={'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)'}
        )
        with urllib.request.urlopen(req) as response, open(dest_path, 'wb') as out_file:
            shutil.copyfileobj(response, out_file)
    except Exception as e:
        raise Exception(f"Failed to download file from {url}: {str(e)}")


def obtain_audio(url: str, job: str) -> Path:
    """
    Fetch audio for a URL. Streaming-page URLs (YouTube) are resolved to
    their best audio stream via yt-dlp (self-hosted extraction, no external
    APIs); anything else is treated as a direct file download.
    """
    if "youtube.com" in url or "youtu.be" in url:
        import yt_dlp

        out_tmpl = str(UPLOAD_DIR / f"{job}_dl.%(ext)s")
        opts = {
            "format": "bestaudio/best",
            "outtmpl": out_tmpl,
            "quiet": True,
            "no_warnings": True,
            "noplaylist": True,
        }
        with yt_dlp.YoutubeDL(opts) as ydl:
            info = ydl.extract_info(url, download=True)
            return Path(ydl.prepare_filename(info))

    dest = UPLOAD_DIR / f"{job}_remote_track.mp3"
    download_file(url, dest)
    return dest

def separate_stems(y, sr):
    """
    Frequency-domain center-channel vocal isolation.

    The previous implementation subtracted channels in the time domain
    ((L-R)/2), which removed EVERYTHING panned to the center — bass, kick
    and snare included — and its "vocals" output was just the mono mix.

    This version suppresses only the content that is simultaneously:
      1) center-panned  (soft mask from center/side magnitude dominance),
      2) inside the vocal frequency band (~120 Hz – 7.8 kHz), so bass,
         kick fundamentals and cymbal air are left untouched,
      3) harmonic (HPSS mask), so center-panned drums stay in the mix.

    Returns (vocals_mono, instrumental, is_stereo).
    """
    if y.ndim < 2:
        # Mono source: no spatial information — harmonic/percussive split
        # is the honest best-effort fallback.
        harmonic, percussive = librosa.effects.hpss(y)
        return harmonic, percussive, False

    left, right = y[0], y[1]
    n_fft, hop = 4096, 1024

    stft_l = librosa.stft(left, n_fft=n_fft, hop_length=hop)
    stft_r = librosa.stft(right, n_fft=n_fft, hop_length=hop)
    center = (stft_l + stft_r) / 2
    side = (stft_l - stft_r) / 2

    # 1) Center dominance (0..1). Squared to bias toward precision:
    #    less instrument bleed into vocals AND less energy subtracted
    #    from the instrumental.
    eps = 1e-9
    center_mask = (np.abs(center) / (np.abs(center) + np.abs(side) + eps)) ** 2

    # 2) Vocal band limiter — bins outside keep the instrumental intact.
    freqs = librosa.fft_frequencies(sr=sr, n_fft=n_fft)
    band = ((freqs >= 120.0) & (freqs <= 7800.0)).astype(np.float32)[:, None]

    # 3) Harmonic share of the center (vocals are harmonic; drums are not).
    harm, perc = librosa.decompose.hpss(center, margin=2.0)
    harm_mask = np.abs(harm) / (np.abs(harm) + np.abs(perc) + eps)

    vocal_spec = center * (center_mask * harm_mask * band)

    length = left.shape[0]
    vocals = librosa.istft(vocal_spec, hop_length=hop, length=length)
    inst_l = librosa.istft(stft_l - vocal_spec, hop_length=hop, length=length)
    inst_r = librosa.istft(stft_r - vocal_spec, hop_length=hop, length=length)
    instrumental = np.stack([inst_l, inst_r])
    return vocals, instrumental, True


@app.post("/api/separate")
def separate_audio(
    file: UploadFile = File(None),
    url: str = Query(None)
):
    """
    Separates an audio track into Vocal and Instrumental stems.
    Accepts either an uploaded file or a direct audio URL.
    Sync endpoint on purpose: FastAPI runs it in a worker thread, so the
    CPU-heavy DSP does not block the event loop.
    """
    if not file and not url:
        raise HTTPException(status_code=400, detail="Must provide either an uploaded file or a URL")

    filename = file.filename if file else "remote_track.mp3"
    # Unique job prefix prevents filename collisions and stale-cache hits.
    job = uuid.uuid4().hex[:8]
    temp_input_path = UPLOAD_DIR / f"{job}_{filename}"

    try:
        if file:
            # Save uploaded file
            with open(temp_input_path, "wb") as buffer:
                shutil.copyfileobj(file.file, buffer)
        else:
            # Resolve streaming URLs via yt-dlp, plain files via HTTP
            temp_input_path = obtain_audio(url, job)

        # Load audio (mono=False preserves stereo)
        y, sr = librosa.load(str(temp_input_path), mono=False, sr=None)

        y_vocal, y_inst, _ = separate_stems(y, sr)

        stem = Path(filename).stem
        vocal_filename = f"{job}_{stem}_vocals.wav"
        inst_filename = f"{job}_{stem}_instrumental.wav"

        # soundfile expects (frames, channels) for multichannel data
        sf.write(str(STATIC_DIR / vocal_filename), y_vocal.T if y_vocal.ndim > 1 else y_vocal, sr)
        sf.write(str(STATIC_DIR / inst_filename), y_inst.T if y_inst.ndim > 1 else y_inst, sr)

        # BREAKING: URLs are now host-relative (/static/...) instead of
        # hardcoded http://localhost:5003 — required for the nginx-proxied
        # production path and any non-local deployment. No consumer existed
        # before this change (the frontend never called this endpoint).
        return {
            "vocalsUrl": f"/static/{vocal_filename}",
            "instrumentalUrl": f"/static/{inst_filename}"
        }

    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Separation failed: {str(e)}")
    finally:
        if temp_input_path.exists():
            os.remove(temp_input_path)

@app.post("/api/analyze")
async def analyze_audio(
    file: UploadFile = File(None),
    url: str = Query(None)
):
    """
    Analyzes audio tempo (BPM) and beat positions.
    Accepts either an uploaded file or a direct audio URL.
    """
    if not file and not url:
        raise HTTPException(status_code=400, detail="Must provide either an uploaded file or a URL")

    filename = file.filename if file else "remote_track.mp3"
    temp_input_path = UPLOAD_DIR / filename

    try:
        if file:
            with open(temp_input_path, "wb") as buffer:
                shutil.copyfileobj(file.file, buffer)
        else:
            download_file(url, temp_input_path)

        # Load audio (mono for beat tracking)
        y, sr = librosa.load(str(temp_input_path), sr=None)

        # Estimate tempo and beat frames
        tempo, beat_frames = librosa.beat.beat_track(y=y, sr=sr)
        
        # Convert beat frames to timestamps
        beat_times = librosa.frames_to_time(beat_frames, sr=sr).tolist()
        
        float_tempo = float(tempo[0]) if isinstance(tempo, np.ndarray) else float(tempo)

        return {
            "bpm": round(float_tempo, 2),
            "beatTimes": [round(t, 2) for t in beat_times[:100]]
        }

    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Analysis failed: {str(e)}")
    finally:
        if temp_input_path.exists():
            os.remove(temp_input_path)

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=5003)
