# AGENTS.md: rules for coding agents in this repo

This repo is a **public** showcase of non-text work made by frontier models. Some cases are built by an AI coding pipeline ([ai-coding-pipeline](https://github.com/liangruibupt/ai-coding-pipeline)): a lead agent opens GitHub issues, worker agents pick up issues labelled with their crew name, build and verify the work, and open PRs; the lead re-runs the checks and merges.

## Read first
1. `README.md`: repo layout and the directory conventions (one self-contained directory per model, `NN-name/` cases, no rendered output in git).
2. `gpt-6.2-astra/SPEC.md`: the requirements for the pipeline-built cases. Only the lead changes it.
3. The model directory's own `README.md`, and the case's `README.md` / `HANDOFF.md` when they exist.

## Workflow (one issue = one branch = one PR)
1. Branch from the latest `master`: `feat/<task-id>-<short-name>`. Never push to `master`.
2. Change only what the issue's scope names. Do not touch other model directories.
3. Run every command in `.pipeline/config.json` → `verify` before opening the PR, and make them pass.
4. Keep evidence in `gpt-6.2-astra/evidence/<task-id>/`: `commands.log` (full output with exit codes), screenshots of what the task adds, and `verify.md` (one command to re-run the checks, what was asserted, what was not covered).
5. The PR body says `Closes #<issue>`, lists the evidence, and is honest about gaps.
6. Change labels with the REST API (`gh api -X POST repos/<repo>/issues/<N>/labels -f 'labels[]=<label>'`, `gh api -X DELETE .../labels/<label>`), never `gh pr edit`.

## Verification
- Every case must open by **double-clicking `index.html` (file://), with no server**. Load scripts as classic `<script src>` files (Three.js as the IIFE bundle the model directory builds), and never `fetch` a local file at runtime: browsers block it on file://. Embed binary data (for example a glTF model) as a JS file.
- Browser checks assert behaviour through a debug handle (`window.__showcase`) and still keep at least one screenshot. Do not just eyeball screenshots.

## Never
- Commit secrets or tokens, or write cloud account IDs, instance IDs, role or profile names, ARNs, private IPs or hostnames anywhere: code, docs, issues, PRs, comments, evidence. Scrub `commands.log` before committing. **This repo is public.**
- Use brand names, logos or copyrighted 3D models, textures or audio. Generate assets with code (Three.js, Blender scripts, Web Audio) or use CC0 assets and record their source in the case README.
- Commit rendered video, `out/` folders or `node_modules/`.
- Skip or weaken tests to make checks pass, edit `gpt-6.2-astra/SPEC.md`, or merge your own PR.
