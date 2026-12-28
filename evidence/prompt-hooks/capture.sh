#!/bin/sh
mode="$(cat /tmp/prompt-hook-mode 2>/dev/null)"
cat > "/tmp/prompt-hook-home/payload-${mode:-unknown}.json"
if [ "$mode" = "block" ]; then
  echo 'blocked by validation hook' >&2
  exit 2
fi
if [ "$mode" = "json" ]; then
  printf '%s\n' '{"decision":"block","reason":"json decision blocked prompt"}'
  exit 0
fi
exit 0
