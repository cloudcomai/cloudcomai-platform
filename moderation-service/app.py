import os, tempfile, subprocess, shutil, hashlib
from pathlib import Path
from typing import Optional
from fastapi import FastAPI, UploadFile, File, Header, HTTPException
from PIL import Image, ImageSequence, UnidentifiedImageError
from nudenet import NudeDetector

API_KEY=os.environ.get("MODERATION_API_KEY","")
IMAGE_THRESHOLD=float(os.environ.get("NSFW_REJECT_THRESHOLD","0.78"))
REVIEW_THRESHOLD=float(os.environ.get("NSFW_REVIEW_THRESHOLD","0.45"))
FRAME_INTERVAL=float(os.environ.get("VIDEO_FRAME_INTERVAL_SECONDS","2.0"))
MAX_FRAMES=int(os.environ.get("VIDEO_MAX_FRAMES","180"))
MAX_BYTES=int(os.environ.get("MAX_MEDIA_BYTES",100*1024*1024))
LABELS={"FEMALE_GENITALIA_COVERED","FEMALE_GENITALIA_EXPOSED","MALE_GENITALIA_EXPOSED","ANUS_COVERED","ANUS_EXPOSED","FEMALE_BREAST_EXPOSED","FEMALE_BREAST_COVERED","BUTTOCKS_EXPOSED"}
app=FastAPI(title="CloudComAI Media Moderation", version="1.0.0")
detector=None

@app.on_event("startup")
def load_model():
    global detector
    detector=NudeDetector()

@app.get("/health")
def health():
    if detector is None: raise HTTPException(503,"Model unavailable")
    return {"status":"ok","engine":"nudenet","version":"1.0.0"}

def inspect_image(path: Path):
    results=detector.detect(str(path))
    scores=[float(x.get("score",0)) for x in results if x.get("class") in LABELS]
    return max(scores,default=0.0)

def inspect_gif(path: Path):
    max_score=0.0
    with Image.open(path) as im:
        count=0
        for frame in ImageSequence.Iterator(im):
            if count>=MAX_FRAMES: break
            with tempfile.NamedTemporaryFile(suffix=".png",dir="/tmp/moderation",delete=False) as tmp:
                frame.convert("RGB").save(tmp.name,format="PNG")
                temp=Path(tmp.name)
            try: max_score=max(max_score,inspect_image(temp))
            finally: temp.unlink(missing_ok=True)
            count+=1
    return max_score,count

def inspect_video(path: Path):
    if not shutil.which("ffmpeg"): raise RuntimeError("ffmpeg unavailable")
    with tempfile.TemporaryDirectory(dir="/tmp/moderation") as directory:
        pattern=str(Path(directory)/"frame-%06d.jpg")
        cmd=["ffmpeg","-nostdin","-v","error","-i",str(path),"-vf",f"fps=1/{FRAME_INTERVAL},scale='min(640,iw)':-2","-frames:v",str(MAX_FRAMES),"-q:v","5",pattern]
        subprocess.run(cmd,check=True,timeout=240,capture_output=True)
        frames=sorted(Path(directory).glob("frame-*.jpg"))
        if not frames: raise RuntimeError("No decodable video frames")
        score=max((inspect_image(frame) for frame in frames),default=0.0)
        return score,len(frames)

@app.post("/v1/moderate")
async def moderate(file: UploadFile=File(...), authorization: Optional[str]=Header(default=None)):
    if not API_KEY or authorization != "Bearer "+API_KEY: raise HTTPException(401,"Unauthorized")
    suffix=Path(file.filename or "upload.bin").suffix[:12]
    total=0
    with tempfile.NamedTemporaryFile(suffix=suffix,dir="/tmp/moderation",delete=False) as tmp:
        path=Path(tmp.name)
        try:
            while True:
                chunk=await file.read(1024*1024)
                if not chunk: break
                total+=len(chunk)
                if total>MAX_BYTES: raise HTTPException(413,"Media exceeds moderation limit")
                tmp.write(chunk)
        except Exception:
            path.unlink(missing_ok=True); raise
    try:
        mime=(file.content_type or "").lower()
        frames=1
        if mime=="image/gif" or suffix.lower()==".gif": score,frames=inspect_gif(path)
        elif mime.startswith("image/"): score=inspect_image(path)
        elif mime.startswith("video/"): score,frames=inspect_video(path)
        else: return {"decision":"approved","score":0.0,"frames_checked":0,"reason":"not_visual_media"}
        decision="rejected" if score>=IMAGE_THRESHOLD else ("review" if score>=REVIEW_THRESHOLD else "approved")
        return {"decision":decision,"score":round(score,5),"frames_checked":frames,"model":"NudeNet","sha256":hashlib.sha256(path.read_bytes()).hexdigest()}
    except (UnidentifiedImageError, subprocess.CalledProcessError, subprocess.TimeoutExpired, RuntimeError) as exc:
        raise HTTPException(503,"Moderation could not complete; fail-closed") from exc
    finally:
        path.unlink(missing_ok=True)
