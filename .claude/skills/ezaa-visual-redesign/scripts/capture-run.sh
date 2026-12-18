#!/bin/sh
# Runs every generated capture script of one device class in its own browser (capture-gen.mjs first).
# usage: sh capture-run.sh <runs-dir> desktop|mobile
# Desktop and mobile can run at the same time (separate sessions). A whole app in two themes takes
# 10 to 15 minutes. Each line reports ok=<shots> fail=<steps that failed>; the failed ones are
# listed, with why, in logs-<runs-dir>/<name>.txt beside it.
RUNS="$1"; CLS="$2"; SES="cap-$CLS"
[ -d "$RUNS" ] && [ -n "$CLS" ] || { echo "usage: sh capture-run.sh <runs-dir> desktop|mobile"; exit 2; }
LOGS="$RUNS/../logs-$(basename "$RUNS")"
mkdir -p "$LOGS"
playwright-cli -s=$SES close >/dev/null 2>&1
if [ "$CLS" = mobile ]; then playwright-cli -s=$SES open --mobile about:blank >/dev/null 2>&1; else playwright-cli -s=$SES open about:blank >/dev/null 2>&1; fi
for f in "$RUNS"/*-"$CLS".js; do
  [ -f "$f" ] || { echo "no $CLS scripts in $RUNS: run capture-gen.mjs first"; break; }
  name=$(basename "$f" .js)
  playwright-cli -s=$SES run-code --filename="$f" > "$LOGS/$name.txt" 2>&1
  echo "$name ok=$(grep -oE 'ok [0-9]+x[0-9]+' "$LOGS/$name.txt" | wc -l | tr -d ' ') fail=$(grep -oE 'FAIL [0-9]+x[0-9]+|^### Error' "$LOGS/$name.txt" | wc -l | tr -d ' ')"
done
playwright-cli -s=$SES close >/dev/null 2>&1
echo "capture $CLS done; logs in $LOGS"
