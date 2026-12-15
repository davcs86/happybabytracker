#!/usr/bin/env bash
# Runs ci.yml's publish step under a stub docker for each ref: main moves :main only after both :<sha> tags exist, and
# release/legacy pushes both :<sha> tags and never :main. Needs python3 with PyYAML.
set -euo pipefail
cd "$(dirname "$0")/.."

python3 - <<'PY'
import os
import re
import stat
import subprocess
import sys
import tempfile

import yaml

workflow = yaml.safe_load(open(".github/workflows/ci.yml"))
on = workflow.get("on", workflow.get(True))  # PyYAML reads the bare key `on` as true
step = next(s for s in workflow["jobs"]["images"]["steps"] if s.get("name") == "Push to GHCR and print the digests")
sha = "1" * 40
images = ("api", "ui")
problems = []


def condition(event, ref):
    expr = step.get("if", "true")
    if not re.fullmatch(r"(\s|github\.event_name|github\.ref|==|!=|&&|\|\||\(|\)|'[^']*'|true|false)*", expr):
        sys.exit(f"ci-publish-test: unsupported expression in the publish step's if: {expr}")
    expr = (expr.replace("github.event_name", repr(event)).replace("github.ref", repr(ref))
            .replace("&&", " and ").replace("||", " or ").replace("true", "True").replace("false", "False"))
    return eval(expr, {"__builtins__": {}})


def publish(ref):
    with tempfile.TemporaryDirectory() as tmp:
        log, summary = os.path.join(tmp, "docker.log"), os.path.join(tmp, "summary")
        stub = os.path.join(tmp, "docker")
        with open(stub, "w") as f:
            f.write('#!/usr/bin/env bash\necho "$*" >> "$DOCKER_LOG"\n'
                    'case "$1" in\n  login) cat > /dev/null ;;\n'
                    '  inspect) echo "${!#}@sha256:' + "0" * 64 + '" ;;\nesac\n')
        os.chmod(stub, os.stat(stub).st_mode | stat.S_IXUSR)
        env = dict(os.environ, PATH=f"{tmp}:{os.environ['PATH']}", DOCKER_LOG=log, GITHUB_STEP_SUMMARY=summary,
                   GITHUB_REF=ref, GITHUB_SHA=sha, GITHUB_ACTOR="ci", GITHUB_TOKEN="stub")
        subprocess.run(["bash", "--noprofile", "--norc", "-eo", "pipefail", "-c", step["run"]], env=env, check=True,
                       stdout=subprocess.DEVNULL)
        return open(log).read().splitlines(), open(summary).read().splitlines()


cases = [("pull_request", "refs/pull/1/merge", False), ("push", "refs/heads/main", True),
         ("push", "refs/heads/release/legacy", True)]
for event, ref, publishes in cases:
    branch = ref.removeprefix("refs/heads/")
    if event == "push" and branch not in on["push"]["branches"]:
        problems.append(f"{ref}: a push does not run ci")
    if condition(event, ref) != publishes:
        problems.append(f"{event} {ref}: the publish step {'does not run' if publishes else 'runs'}")
    if not publishes:
        continue
    calls, summary = publish(ref)
    pushes = [c.split(" ", 1)[1] for c in calls if c.startswith("push ")]
    for name in images:
        if f"ghcr.io/davcs86/happybabytracker-{name}:{sha}" not in pushes:
            problems.append(f"{ref}: {name} :<sha> not pushed")
    moved = [i for i, p in enumerate(pushes) if p.endswith(":main")]
    if branch == "main":
        if len(moved) != len(images):
            problems.append(f"{ref}: :main pushed {len(moved)} times, want {len(images)}")
        elif min(moved) < max(i for i, p in enumerate(pushes) if p.endswith(f":{sha}")):
            problems.append(f"{ref}: :main moved before both :<sha> tags exist")
    elif moved or any(c.startswith("tag ") and c.endswith(":main") for c in calls):
        problems.append(f"{ref}: moves :main")
    if len(summary) != len(images):
        problems.append(f"{ref}: {len(summary)} digests in the step summary, want {len(images)}")
for line in problems:
    print(f"FAIL: {line}")
print(f"ci-publish-test: {len(cases)} cases checked, {len(problems)} problems")
sys.exit(1 if problems else 0)
PY
