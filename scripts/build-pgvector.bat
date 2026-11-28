@echo off
rem Builds and installs pgvector on Windows. Run from an ADMINISTRATOR terminal.
rem Needs: Git, Visual Studio Build Tools (C++ workload), PostgreSQL.
rem Override PGROOT or VCVARS if your paths differ.
setlocal
if not defined PGROOT set "PGROOT=C:\Program Files\PostgreSQL\19"
if not defined VCVARS set "VCVARS=C:\Program Files (x86)\Microsoft Visual Studio\18\BuildTools\VC\Auxiliary\Build\vcvars64.bat"
set "SRC=%TEMP%\pgvector-%RANDOM%%RANDOM%"

call "%VCVARS%" >nul || exit /b 1
git clone --depth 1 --branch v0.8.7 https://github.com/pgvector/pgvector.git "%SRC%" || exit /b 1
cd /d "%SRC%" || exit /b 1
nmake /NOLOGO /F Makefile.win || exit /b 1
nmake /NOLOGO /F Makefile.win install || exit /b 1
echo pgvector installed into "%PGROOT%"
