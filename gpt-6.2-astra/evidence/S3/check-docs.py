"""Check the two indexes and scan additions since the pipeline bootstrap."""
import re
import subprocess
from pathlib import Path

root = Path(subprocess.check_output(["git", "rev-parse", "--show-toplevel"], text=True).strip())
for index in [root / "README.md", root / "gpt-6.2-astra/README.md"]:
    links = re.findall(r"\]\(([^)]+)\)", index.read_text())
    for link in links:
        if link.startswith("https://"):
            subprocess.run(["curl", "-fsSL", "--retry", "2", "--max-time", "30", "-o", "/dev/null", link], check=True)
        elif not (index.parent / link).exists():
            raise SystemExit(f"Broken link in {index.name}: {link}")
    print(f"{index.relative_to(root)}: {len(links)} destinations resolved", flush=True)

patterns = [
    r"arn:(?:aws|aws-cn|aws-us-gov):|\b(?:i|sg|vpc|subnet|eni|ami)-[a-f0-9]{8,17}\b",
    r"(?<![.\w])\d{12}(?![.\w])",
    r"\b(?:10\.\d+|172\.(?:1[6-9]|2\d|3[01])|192\.168)\.\d+\.\d+\b",
    r"\bip-\d+-\d+-\d+-\d+|\.compute\.internal\b",
    r"(?:instance-profile/|assumed-role/|role/)[\w+=,.@-]+|AWS_PROFILE\s*=\s*[\w-]+",
    r"\b(?:AKIA|ASIA)[A-Z0-9]{16}\b|gh[pousr]_[a-zA-Z0-9]{20,}|github_pat_[a-zA-Z0-9_]{20,}",
    r"-----BEGIN [A-Z ]*PRIVATE KEY-----|sk-[a-zA-Z0-9_-]{24,}",
]
diff = subprocess.check_output(["git", "diff", "--no-color", "-U0", "cd0a617", "--"], cwd=root)
for line in diff.decode(errors="replace").splitlines():
    if line.startswith("+++ "):
        filename = line[4:]
    elif line.startswith("+"):
        for pattern in patterns:
            if re.search(pattern, line[1:]):
                raise SystemExit(f"Inspect {filename} for pattern {patterns.index(pattern) + 1}")
