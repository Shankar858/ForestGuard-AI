@echo off
echo Starting ForestGuard AI Backend...

"C:\Users\Kaviy\AppData\Local\Programs\Python\Python312\python.exe" -m uvicorn main:app --reload --port 8000

echo.
echo Press any key to exit...
pause >nul
