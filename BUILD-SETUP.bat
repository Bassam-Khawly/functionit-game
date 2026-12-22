@echo off
setlocal
title FunctionIT - Windows Setup Installer Builder

echo ==================================================
echo   FunctionIT - Classic Windows Setup Builder
echo ==================================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js is not installed.
  echo Download Node.js LTS from https://nodejs.org/ and run this file again.
  pause
  exit /b 1
)

echo [1/4] Installing dependencies...
call npm install --legacy-peer-deps
if errorlevel 1 (
  echo [ERROR] npm install failed.
  pause
  exit /b 1
)

echo.
echo [2/4] Building FunctionIT game + Setup wizard (.exe)...
call npm run desktop:build:win
if errorlevel 1 (
  echo [ERROR] Desktop build failed.
  pause
  exit /b 1
)

echo.
echo [3/4] Packaging upload-ready game zip for your website...
powershell -NoProfile -Command "$stage = 'release\_pkg'; if (Test-Path $stage) { Remove-Item -Recurse -Force $stage }; New-Item -ItemType Directory -Path $stage | Out-Null; Copy-Item 'release\FunctionIT-Setup-1.0.0.exe' $stage; 'FunctionIT v1.0.0 (Windows Installer)`r`n`r`n1. Double-click FunctionIT-Setup-1.0.0.exe.`r`n2. Follow the setup wizard (choose install folder + Desktop shortcut).`r`n3. Launch FunctionIT and play offline. All progress saves locally in %%APPDATA%%\FunctionIT\save.json.' | Set-Content (Join-Path $stage 'INSTALL.txt'); if (Test-Path 'release\FunctionIT-1.0.0-Windows-Setup.zip') { Remove-Item -Force 'release\FunctionIT-1.0.0-Windows-Setup.zip' }; Compress-Archive -Path (Join-Path $stage '*') -DestinationPath 'release\FunctionIT-1.0.0-Windows-Setup.zip'; Remove-Item -Recurse -Force $stage"

echo.
echo [4/4] Done!
echo.
echo Upload THIS file to your website:
echo   release\FunctionIT-1.0.0-Windows-Setup.zip
echo.
echo Direct Setup wizard EXE:
echo   release\FunctionIT-Setup-1.0.0.exe
echo.
echo Portable EXE (no install):
echo   release\FunctionIT-Portable-1.0.0.exe
echo.
if exist release explorer release
pause
