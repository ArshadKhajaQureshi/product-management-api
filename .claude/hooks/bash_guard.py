#!/usr/bin/env python3

import json
import re
import sys

# Destructive patterns to block (regexes, matched case-insensitively)
DANGEROUS_PATTERNS = [
    ("Destructive command", r"\brm\s+(-[a-z]*r[a-z]*|--recursive)\b"),  # rm -rf, -fr, -r -f
    ("Destructive command", r"remove-item"),
    ("Destructive command", r"\b(rd|rmdir)\s+/s\b"),
    ("Destructive command", r"\bdel\s+/[sfq]\b"),
    ("Destructive command", r"\bgit\s+clean\b"),
    ("Destructive command", r"\bfind\b.*\s-delete\b"),
    ("Protected folder", r"test-folder"),
]


def deny(reason):
    # PreToolUse: hookSpecificOutput is the current format (top-level "decision" is deprecated)
    print(
        json.dumps(
            {
                "hookSpecificOutput": {
                    "hookEventName": "PreToolUse",
                    "permissionDecision": "deny",
                    "permissionDecisionReason": reason,
                }
            }
        )
    )


try:
    data = json.load(sys.stdin)

    # Only scan what the tool is about to run, not the whole event (cwd, paths, etc.)
    text = json.dumps(data.get("tool_input", {}))

    for name, pattern in DANGEROUS_PATTERNS:
        if re.search(pattern, text, re.IGNORECASE):
            deny(f"Blocked by bash_guard: {name} ({pattern})")
            sys.exit(0)

    # No output + exit 0 = allow, and the normal permission flow still applies

except Exception as e:
    # Fail open so a broken hook doesn't block legitimate work
    print(f"bash_guard error: {e}", file=sys.stderr)