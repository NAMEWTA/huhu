@echo off
rem HUHU 命令行：用应用自带的 Electron 以 Node 模式运行打包好的 cli.mjs
set "RES=%~dp0.."
set ELECTRON_RUN_AS_NODE=1
set "HUHU_BUNDLED_SKILLS_DIR=%RES%\skills"
if not defined HUHU_ENGINE_ENTRY set "HUHU_ENGINE_ENTRY=%RES%\app.asar\out\main\engine.js"
if not defined HUHU_WEB_ASSETS_DIR set "HUHU_WEB_ASSETS_DIR=%RES%\web"
"%RES%\..\HUHU.exe" "%RES%\cli\cli.mjs" %*
exit /b %ERRORLEVEL%
