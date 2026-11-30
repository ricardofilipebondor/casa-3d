@echo off
rem Starts the 3D house walkthrough on http://localhost:8123 and opens it in the browser.
cd /d "%~dp0"
start "" http://localhost:8123/
python -m http.server 8123 --directory web
