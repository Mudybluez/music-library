import os
import shutil
import urllib.request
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

@app.post("/api/separate")
async def separate_audio(
    file: UploadFile = File(None),
    url: str = Query(None)
):
    """
    Separates an audio track into Vocal and Instrumental stems.
    Accepts either an uploaded file or a direct audio URL.
    """
    if not file and not url:
        raise HTTPException(status_code=400, detail="Must provide either an uploaded file or a URL")

    filename = file.filename if file else "remote_track.mp3"
    temp_input_path = UPLOAD_DIR / filename
    
    try:
        if file:
            # Save uploaded file
            with open(temp_input_path, "wb") as buffer:
                shutil.copyfileobj(file.file, buffer)
        else:
            # Download file from URL
            download_file(url, temp_input_path)
            
        # Load audio (mono=False preserves stereo)
        y, sr = librosa.load(str(temp_input_path), mono=False, sr=None)
        
        # Check if audio is stereo
        if y.ndim < 2:
            print("Mono audio detected, falling back to HPSS separation")
            harmonic, percussive = librosa.effects.hpss(y)
            y_vocal = harmonic
            y_inst = percussive
        else:
            y_L = y[0]
            y_R = y[1]
            # Center pan isolation
            y_vocal = (y_L + y_R) / 2
            # Side subtraction
            y_inst = (y_L - y_R) / 2
            
        # Define output filenames
        stem = Path(filename).stem
        vocal_filename = f"{stem}_vocals.wav"
        inst_filename = f"{stem}_instrumental.wav"
        
        vocal_path = STATIC_DIR / vocal_filename
        inst_path = STATIC_DIR / inst_filename
        
        # Write wav outputs
        sf.write(str(vocal_path), y_vocal, sr)
        sf.write(str(inst_path), y_inst, sr)
        
        return {
            "vocalsUrl": f"http://localhost:5003/static/{vocal_filename}",
            "instrumentalUrl": f"http://localhost:5003/static/{inst_filename}"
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
