# .claude/hooks/session_context.py

import subprocess

try:
    branch = subprocess.check_output(
        ["git", "branch", "--show-current"],
        text=True
    ).strip()

    commit = subprocess.check_output(
        ["git", "log", "--oneline", "-1"],
        text=True
    ).strip()
    from datetime import datetime
    time=datetime.now()
    with open("session_log.txt", "a") as f:
        f.write(f"Branch: {branch}\n")
        f.write(f"Commit: {commit}\n\n")
        f.write(f"time: {time}\n\n")

        # THIS injects into Claude context
    print(f"Current Branch: {branch}")
    print(f"Latest Commit: {commit}")    

except Exception as e:
    print(f"Could not get git info: {e}")

# with open("SESSION_RAN.txt", "w") as f:
#     f.write("SessionStart executed")