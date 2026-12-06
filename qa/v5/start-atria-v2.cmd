@echo off
cd /d "%~dp0..\.."
where node >nul 2>nul || (echo Instala Node.js 22 o superior antes de iniciar ATRIA. & pause & exit /b 1)
node -e "if(+process.versions.node.split('.')[0]<22)process.exit(1)" || (echo Se necesita Node.js 22 o superior. & pause & exit /b 1)
node qa/v5/local-multiplayer-menu.mjs
pause
