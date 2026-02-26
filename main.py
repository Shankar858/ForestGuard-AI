from fastapi import FastAPI, UploadFile, File
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
import time
import random
import tempfile
import cv2
import io
import os
import urllib.request
import urllib.parse
import json

from utils.change_detection import detect_deforestation
from utils.yolo_detect import detect_intrusion

app = FastAPI(title="ForestGuard AI Backend")

# Disable CORS restrictions so our local HTML file can communicate with this API
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], # Allows all origins
    allow_credentials=False,
    allow_methods=["*"], # Allows all methods
    allow_headers=["*"], # Allows all headers
    expose_headers=["X-Change-Percent"] # Allows browser JS to read this custom response header
)

@app.get("/")
def read_root():
    return {"message": "ForestGuard AI Backend Flow. APIs: /analyze, /detect_deforestation, /detect_intrusion"}

@app.post("/analyze")
async def analyze_image(file: UploadFile = File(...)):
    """
    Original mocked analyze endpoint to keep UI intact
    """
    time.sleep(2)
    degraded = random.randint(40, 90)
    intact = 100 - degraded

    if degraded > 60:
        condition = "⚠️ High-Risk Deforestation Detected"
        recommendation = "Escalate to regional forest officer for immediate verification."
    elif degraded > 30:
        condition = "⚠️ Moderate Thinning Detected"
        recommendation = "Monitor area closely in next satellite pass."
    else:
        condition = "✅ Healthy Forest / Minimal Change"
        recommendation = "No action required."

    return {
        "filename": file.filename,
        "condition": condition,
        "confidence_score": round(random.uniform(88.0, 98.5), 1),
        "affected_area_hectares": round(random.uniform(1.2, 5.5), 2),
        "degraded_percent": degraded,
        "intact_percent": intact,
        "recommendation": recommendation,
        "ndvi_mean_value": round(random.uniform(0.1, 0.9), 2)
    }

@app.post("/detect_deforestation")
async def api_detect_deforestation(before_img: UploadFile = File(...), after_img: UploadFile = File(...)):
    """
    Merged from nithish188/ForestGuardAI repository.
    Takes two images, calculates change detection directly from memory.
    """
    import numpy as np

    # Read bytes from upload
    b_contents = await before_img.read()
    a_contents = await after_img.read()

    # Convert to numpy arrays
    nparr_b = np.frombuffer(b_contents, np.uint8)
    nparr_a = np.frombuffer(a_contents, np.uint8)

    # Decode directly using OpenCV (Avoids Windows TempFile locking crashes)
    before_decoded = cv2.imdecode(nparr_b, cv2.IMREAD_COLOR)
    after_decoded = cv2.imdecode(nparr_a, cv2.IMREAD_COLOR)

    if before_decoded is None or after_decoded is None:
        # Fallback if image format is totally unsupported
        return StreamingResponse(io.BytesIO(b""), media_type="image/jpeg", status_code=400)

    # Process Change Detection Core Algorithm inline
    before_resized = cv2.resize(before_decoded, (600, 600))
    after_resized = cv2.resize(after_decoded, (600, 600))
    
    diff = cv2.absdiff(before_resized, after_resized)
    gray = cv2.cvtColor(diff, cv2.COLOR_BGR2GRAY)
    _, thresh = cv2.threshold(gray, 30, 255, cv2.THRESH_BINARY)
    
    after_highlight = after_resized.copy()
    after_highlight[thresh == 255] = [0, 0, 255]
    
    percent = round((np.sum(thresh == 255) / thresh.size) * 100, 2)

    # Encode result to return
    _, buffer = cv2.imencode('.jpg', after_highlight)
    io_buf = io.BytesIO(buffer)
    
    # You could return the image directly or return metadata
    return StreamingResponse(io_buf, media_type="image/jpeg", headers={"X-Change-Percent": str(percent)})

@app.post("/detect_intrusion")
async def api_detect_intrusion(image: UploadFile = File(...)):
    """
    Merged from nithish188/ForestGuardAI repository.
    Takes one image, calculates YOLO object detection directly from memory.
    """
    import numpy as np

    # Read bytes from upload
    contents = await image.read()
    
    # Convert to numpy array
    nparr = np.frombuffer(contents, np.uint8)

    # Decode directly using OpenCV (Avoids Windows TempFile locking crashes)
    img_decoded = cv2.imdecode(nparr, cv2.IMREAD_COLOR)

    if img_decoded is None:
        # Fallback if image format is totally unsupported
        return StreamingResponse(io.BytesIO(b""), media_type="image/jpeg", status_code=400)

    # YOLO inference (If model crashes here, it's missing yolov8n.pt)
    from utils.yolo_detect import model
    results = model(img_decoded)
    result_img = results[0].plot()

    # Encode result to return
    _, buffer = cv2.imencode('.jpg', result_img)
    io_buf = io.BytesIO(buffer)
    
    return StreamingResponse(io_buf, media_type="image/jpeg")

# Dependencies to run:
# pip install fastapi uvicorn python-multipart opencv-python-headless numpy pillow ultralytics torch
# To run: uvicorn main:app --reload --port 8000

@app.get("/auto_scan")
async def auto_scan():
    """
    Simulates automated satellite scanning and triggers an SMS alert 
    to 7548829477 for deforestation or poaching.
    """
    # Simulate processing time
    time.sleep(1)
    
    events = [
        {"type": "deforestation", "location": "Nilgiris (Lat: 11.41, Lng: 76.69)"},
        {"type": "poaching", "location": "Coimbatore (Lat: 10.99, Lng: 76.96)"}
    ]
    
    event = random.choice(events)
    phone_number = "7548829477"
    message = f"ForestGuard ALERT: High-risk {event['type']} detected at {event['location']}! Please dispatch response team."
    
    # Try sending SMS via Fast2SMS (if API key is set in ENV)
    # Alternatively, you can put your API key directly here for the hackathon
    api_key = os.environ.get("FAST2SMS_API_KEY", "")
    sms_status = "Skipped (No API Key) - SMS Simulated"
    
    if api_key:
        try:
            url = "https://www.fast2sms.com/dev/bulkV2"
            params = {
                "authorization": api_key,
                "message": message,
                "language": "english",
                "route": "q",
                "numbers": phone_number
            }
            req = urllib.request.Request(f"{url}?{urllib.parse.urlencode(params)}")
            with urllib.request.urlopen(req) as response:
                result = json.loads(response.read().decode())
                if result.get('return'):
                    sms_status = "Sent Successfully via Fast2SMS"
                else:
                    sms_status = f"Failed: {result.get('message')}"
        except Exception as e:
            sms_status = f"Error sending SMS: {str(e)}"
    
    # Also log to terminal
    print("\n" + "="*40)
    print("🛰️ AUTO SATELLITE SCAN TRIGGERED")
    print(f"🚨 Event: {event['type'].upper()}")
    print(f"📍 Location: {event['location']}")
    print(f"📱 SMS To: {phone_number}")
    print(f"💬 Message: {message}")
    print(f"📡 Status: {sms_status}")
    print("="*40 + "\n")

    return {
        "status": "success",
        "event_type": event["type"],
        "location": event["location"],
        "sms_sent_to": phone_number,
        "message": message,
        "sms_api_status": sms_status
    }

@app.get("/date_scan")
async def date_scan(start_date: str, end_date: str):
    """
    Simulates fetching satellite images between two dates, 
    running change detection, and sending an SMS alert.
    """
    time.sleep(2)  # Simulate image fetching and DL model processing
    
    deforestation_percent = round(random.uniform(2.0, 15.0), 2)
    locations = [
        "Nilgiris (Lat: 11.41, Lng: 76.69)",
        "Coimbatore (Lat: 10.99, Lng: 76.96)",
        "Dharmapuri (Lat: 12.12, Lng: 78.15)"
    ]
    location = random.choice(locations)
    
    phone_number = "7548829477"
    message = f"ForestGuard AI: Sat images from {start_date} to {end_date} analyzed. {deforestation_percent}% deforestation detected at {location}. Dispatch response team!"
    
    api_key = os.environ.get("FAST2SMS_API_KEY", "")
    sms_status = "Skipped (No API Key) - SMS Simulated"
    
    if api_key:
        try:
            url = "https://www.fast2sms.com/dev/bulkV2"
            params = {
                "authorization": api_key,
                "message": message,
                "language": "english",
                "route": "q",
                "numbers": phone_number
            }
            req = urllib.request.Request(f"{url}?{urllib.parse.urlencode(params)}")
            with urllib.request.urlopen(req) as response:
                result = json.loads(response.read().decode())
                if result.get('return'):
                    sms_status = "Sent Successfully via Fast2SMS"
                else:
                    sms_status = f"Failed: {result.get('message')}"
        except Exception as e:
            sms_status = f"Error sending SMS: {str(e)}"
    
    print("\n" + "="*40)
    print("🗓️ TARGETED DATE SCAN COMPLETE")
    print(f"📅 Dates: {start_date} -> {end_date}")
    print(f"🚨 Event: Deforestation ({deforestation_percent}%)")
    print(f"📍 Location: {location}")
    print(f"📱 SMS To: {phone_number}")
    print(f"💬 Message: {message}")
    print(f"📡 Status: {sms_status}")
    print("="*40 + "\n")

    return {
        "status": "success",
        "start_date": start_date,
        "end_date": end_date,
        "deforestation_percent": deforestation_percent,
        "location": location,
        "sms_sent_to": phone_number,
        "message": message,
        "sms_api_status": sms_status
    }
