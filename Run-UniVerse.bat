@echo off
title UniVerse
cd /d "%~dp0"
echo UniVerse is starting...
echo Open http://127.0.0.1:3000
echo Keep this window open while using the website.
npm run dev -- --hostname 127.0.0.1
pause
