import webview
import os
import threading
import uvicorn

# Import the FastAPI backend we saw in your main.py
from main import app as backend_app

def start_backend():
    # Runs the backend on localhost:8000
    uvicorn.run(backend_app, host="127.0.0.1", port=8000, log_level="critical")

def main():
    # 1. Start your backend AI server in a background thread
    t = threading.Thread(target=start_backend, daemon=True)
    t.start()

    # 2. Get the path to your frontend index.html
    current_dir = os.path.dirname(os.path.abspath(__file__))
    frontend_path = os.path.join(current_dir, "index.html")

    # 3. Create a Custom native Desktop Window (No browser needed!)
    window = webview.create_window(
        title='ForestGuard AI Dashboard', 
        url=f'file://{frontend_path}', 
        width=1280, 
        height=800,
        min_size=(800, 600)
    )

    # Start the app
    webview.start()

if __name__ == '__main__':
    main()
