<<<<<<< HEAD
#!/bin/bash
# Cross-platform Python launcher for AI log hooks.
# Prefer the project's virtualenv on Windows/Git Bash.

set -u

# 1. Prefer local virtualenv on Windows
if [ -x ".venv/Scripts/python.exe" ]; then
  exec ".venv/Scripts/python.exe" "$@"
fi

# 2. Unix-style virtualenv fallback
if [ -x ".venv/bin/python" ]; then
  exec ".venv/bin/python" "$@"
fi

# 3. PATH fallbacks
if command -v python3 >/dev/null 2>&1; then
  exec python3 "$@"
elif command -v python >/dev/null 2>&1; then
  exec python "$@"
elif command -v py >/dev/null 2>&1; then
  exec py -3 "$@"
fi

# 4. Probe common Windows Python locations
shopt -s nullglob 2>/dev/null || true

for cand in \
  /c/Users/*/AppData/Local/Programs/Python/Python*/python.exe \
  "/c/Program Files/Python"*/python.exe \
  "/c/Program Files (x86)/Python"*/python.exe \
  /c/Python*/python.exe; do
  if [ -x "$cand" ]; then
    exec "$cand" "$@"
  fi
done

shopt -u nullglob 2>/dev/null || true

# Hooks must not block push
exit 0
=======
#!/bin/sh
set -u

PROJECT_PY="/c/Users/THANHCONG_Computers/P-088/.venv/Scripts/python.exe"

if [ -x "$PROJECT_PY" ]; then
    exec "$PROJECT_PY" "$@"
fi

if command -v python3 >/dev/null 2>&1; then
    exec python3 "$@"
fi

if command -v python >/dev/null 2>&1; then
    exec python "$@"
fi

if command -v py >/dev/null 2>&1; then
    exec py -3 "$@"
fi

exit 0
>>>>>>> d2a1727 (AI log test)
