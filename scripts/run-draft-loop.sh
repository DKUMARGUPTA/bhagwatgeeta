#!/usr/bin/env bash
# Auto-restart wrapper for draft-metadata.ts (checkpoint-resumable).
# Restarts bun after silent crashes and stops when all drafts are done.
cd /home/z/my-project
LOG=draft-metadata.log
for i in $(seq 1 300); do
  echo "=== run $i started $(date '+%H:%M:%S') ===" >> "$LOG"
  timeout -k 10 600 bun run scripts/draft-metadata.ts --batch 8 --gap 12000 --timeout 90000 >> "$LOG" 2>&1
  code=$?
  echo "=== run $i exited code=$code $(date '+%H:%M:%S') ===" >> "$LOG"
  if grep -q "Nothing to do." "$LOG" 2>/dev/null; then
    echo "=== ALL DRAFTS COMPLETE ===" >> "$LOG"
    break
  fi
  # also stop if the last "Verses to draft" was 0
  if tail -50 "$LOG" | grep -q "Nothing to do"; then
    break
  fi
  sleep 5
done
