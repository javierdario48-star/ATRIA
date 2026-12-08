@echo off
cd /d "%~dp0..\.."
where node >nul 2>nul || (echo Instala Node.js 22 o superior. & pause & exit /b 1)
node -e "if(+process.versions.node.split('.')[0]<22)process.exit(1)" || (echo Se necesita Node.js 22 o superior. & pause & exit /b 1)
set "QA_TOOLS=%LOCALAPPDATA%\ATRIA\qa-tools"
set "PLAYWRIGHT_MODULE_PATH=%QA_TOOLS%\node_modules\playwright"
if not exist "%PLAYWRIGHT_MODULE_PATH%\package.json" (
 echo Primera ejecucion: se descargara Playwright y Chromium. No tiene costo.
 call npm install --prefix "%QA_TOOLS%" --no-save --ignore-scripts playwright@1.58.2 || (pause & exit /b 1)
)
call node "%PLAYWRIGHT_MODULE_PATH%\cli.js" install chromium || (pause & exit /b 1)
node qa/v5/companion-lab.mjs
pause
