@echo off
title Stage - building app
cd /d "%~dp0"
echo [1/3] Installing dependencies...
call npm install || goto :err
echo [2/3] Building Stage.exe...
call npx --yes @electron/packager . Stage --platform=win32 --arch=x64 --out=dist --overwrite --ignore="^/dist" --ignore="^/build.bat" --ignore="^/README.md" || goto :err
echo [3/3] Installing and creating shortcuts...
set "DEST=%LOCALAPPDATA%\Stage"
if exist "%DEST%" rmdir /s /q "%DEST%"
xcopy /e /i /q "dist\Stage-win32-x64" "%DEST%" >nul
powershell -NoProfile -Command "$w=New-Object -ComObject WScript.Shell; foreach($d in [Environment]::GetFolderPath('Desktop'),[Environment]::GetFolderPath('Programs')){$s=$w.CreateShortcut($d+'\Stage.lnk');$s.TargetPath='%DEST%\Stage.exe';$s.WorkingDirectory='%DEST%';$s.Save()}"
echo.
echo Done! "Stage" shortcut is now on your Desktop and in the Start menu.
pause
exit /b 0
:err
echo.
echo Something failed. Make sure Node.js is installed and you are online.
pause
exit /b 1
