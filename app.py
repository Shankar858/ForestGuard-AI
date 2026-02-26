import streamlit as st
import streamlit.components.v1 as components
import os

# Configure the Streamlit page
st.set_page_config(
    page_title="ForestGuard AI",
    page_icon="🌿",
    layout="wide",
    initial_sidebar_state="collapsed"
)

# Hide Streamlit's default header and footer for a cleaner dashboard look
hide_st_style = """
            <style>
            #MainMenu {visibility: hidden;}
            footer {visibility: hidden;}
            header {visibility: hidden;}
            .block-container {
                padding-top: 0rem;
                padding-bottom: 0rem;
                padding-left: 0rem;
                padding-right: 0rem;
            }
            iframe {
                border: none;
                width: 100%;
            }
            </style>
            """
st.markdown(hide_st_style, unsafe_allow_html=True)

# Function to read and inline the HTML, CSS, and JS files
def load_web_app():
    # Base directory
    base_dir = os.path.dirname(__file__)

    # Read HTML
    try:
        with open(os.path.join(base_dir, "index.html"), "r", encoding="utf-8") as f:
            html_content = f.read()
    except FileNotFoundError:
        st.error("index.html not found.")
        return

    # Read CSS and inline it
    try:
        with open(os.path.join(base_dir, "style.css"), "r", encoding="utf-8") as f:
            css_content = f.read()
        html_content = html_content.replace('<link rel="stylesheet" href="style.css">', f"<style>{css_content}</style>")
    except FileNotFoundError:
        pass

    # Read JS and inline it
    try:
        with open(os.path.join(base_dir, "script.js"), "r", encoding="utf-8") as f:
            js_content = f.read()
        html_content = html_content.replace('<script src="script.js"></script>', f"<script>{js_content}</script>")
    except FileNotFoundError:
        pass

    # Fix: Streamlit Iframe cannot natively serve local imagery by default properly. 
    # Decode and inline common local assets as Base64 to force them to show up cleanly!
    import base64
    import re
    def inline_local_image(match):
        src = match.group(1)
        if not src.startswith("http") and not src.startswith("data:"):
            try:
                img_path = os.path.join(base_dir, src)
                if os.path.exists(img_path):
                    with open(img_path, "rb") as img_file:
                        encoded = base64.b64encode(img_file.read()).decode('utf-8')
                        mime = "image/png" if src.lower().endswith(".png") else "image/jpeg"
                        return f'src="data:{mime};base64,{encoded}"'
            except Exception:
                pass
        return match.group(0)

    # Search for all src="..." attributes and replace local images automatically
    html_content = re.sub(r'src="([^"]+)"', inline_local_image, html_content)

    # Fix: Expand out the iframe height to handle the added Deforestation widgets
    components.html(html_content, height=1800, scrolling=True)

if __name__ == "__main__":
    load_web_app()
