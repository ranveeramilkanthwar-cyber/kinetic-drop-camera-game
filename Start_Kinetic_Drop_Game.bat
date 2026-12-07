@echo off
setlocal
set "GAMES_DIR=%~dp0"
echo Starting Kinetic Drop Camera Game at http://127.0.0.1:5173 ...
start "" "http://127.0.0.1:5173"
python -m http.server 5173 --bind 127.0.0.1 --directory "%GAMES_DIR%"
pause
