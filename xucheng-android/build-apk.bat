@echo off
setlocal
cd /d %~dp0
if "%ANDROID_HOME%"=="" if not "%ANDROID_SDK_ROOT%"=="" set ANDROID_HOME=%ANDROID_SDK_ROOT%
if "%ANDROID_HOME%"=="" (
  echo ERROR: Set ANDROID_HOME to your Android SDK directory.
  exit /b 2
)
where gradle >nul 2>nul || (echo ERROR: Gradle 8.9 is required. & exit /b 2)
where node >nul 2>nul || (echo ERROR: Node.js is required for regression tests. & exit /b 2)
node --check app\src\main\assets\app.js || exit /b 1
node tests\crypto.test.mjs || exit /b 1
node tests\migration.test.mjs || exit /b 1
node tests\handover.test.mjs || exit /b 1
gradle --no-daemon assembleDebug || exit /b 1
set APK=app\build\outputs\apk\debug\app-debug.apk
if not exist "%APK%" (echo ERROR: APK output missing. & exit /b 1)
echo APK built: %CD%\%APK%
certutil -hashfile "%APK%" SHA256
endlocal
