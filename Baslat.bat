@echo off
setlocal
chcp 65001 >nul
rem PM Takip - Windows baslatici. Bu dosyaya cift tiklamak yeterlidir.

cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo   Node.js bulunamadi.
  echo.
  echo   Bu uygulamayi calistirmak icin bilgisayarinda Node.js olmali.
  echo   https://nodejs.org adresinden "LTS" surumunu indirip kurabilirsin.
  echo   Kurulum bittikten sonra bu dosyaya tekrar cift tikla.
  echo.
  pause
  exit /b 1
)

rem Surum kontrolu. package.json'daki "engines" alanini hicbir sey uygulamiyor
rem (npm install adimi yok), o yuzden burada bakiyoruz. Uygulama fs.cpSync
rem kullaniyor -> en az Node 18 (LTS) gerekiyor.
for /f "delims=" %%v in ('node -p "process.versions.node.split('.')[0]" 2^>nul') do set NODE_ANA=%%v
if not defined NODE_ANA goto :eski
if %NODE_ANA% LSS 18 goto :eski

node server.mjs
set CIKIS=%ERRORLEVEL%

echo.
if not "%CIKIS%"=="0" (
  echo   Uygulama bir hatayla kapandi ^(kod: %CIKIS%^). Yukaridaki mesaja bakabilirsin.
) else (
  echo   Uygulama kapandi. Bu pencereyi kapatabilirsin.
)
pause
exit /b %CIKIS%

:eski
echo.
for /f "delims=" %%s in ('node -v 2^>nul') do echo   Node.js surumun cok eski: %%s
echo.
echo   PM Takip icin en az Node 18 gerekiyor.
echo   https://nodejs.org adresinden "LTS" surumunu kurup tekrar dene.
echo.
pause
exit /b 1
