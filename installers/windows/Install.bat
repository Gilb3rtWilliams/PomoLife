@echo off
setlocal
set "SRC=%~dp0"
set "DEST=%LOCALAPPDATA%\Programs\PomoLife"
if not exist "%SRC%resources.neu" (
  echo Please extract the whole zip first, then run Install.bat from the extracted folder.
  pause
  exit /b 1
)
if not exist "%DEST%" mkdir "%DEST%"
for %%F in (PomoLife.exe resources.neu pomolife.ico) do (
  copy /y "%SRC%%%F" "%DEST%\" >nul || goto :fail
)
powershell -NoProfile -ExecutionPolicy Bypass -Command "$ErrorActionPreference='Stop'; $d=$env:DEST; Unblock-File -LiteralPath (Join-Path $d 'PomoLife.exe'); $w=New-Object -ComObject WScript.Shell; foreach($f in 'Desktop','Programs'){ $s=$w.CreateShortcut((Join-Path ([Environment]::GetFolderPath($f)) 'PomoLife.lnk')); $s.TargetPath=Join-Path $d 'PomoLife.exe'; $s.WorkingDirectory=$d; $s.IconLocation=Join-Path $d 'pomolife.ico'; $s.Save() }" || goto :fail
echo PomoLife is installed. Look for it on your Desktop and in the Start menu.
pause
exit /b 0
:fail
echo Installation failed. Close PomoLife if it is open, then run Install.bat again.
pause
exit /b 1
