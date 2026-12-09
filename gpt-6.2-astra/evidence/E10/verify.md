From the repository root, with Node 22.14+ and Playwright Chromium installed, run

```sh
cd gpt-6.2-astra && npm ci && npm test && npm run verify:browser && python3 -c 'import pathlib,re; r=pathlib.Path("01-turbofan/README.md"); p=r.parent/re.match(r"^# [^\n]+\n\n!\[[^\]]+\]\(([^)]+)\)",r.read_text())[1]; assert p.read_bytes()==pathlib.Path("evidence/S3/exploded.png").read_bytes() and p.stat().st_size<500000; print(p,p.stat().st_size,"bytes")'
```

The browser suite opens the cases over `file://` and checks interactions through `window.__showcase`, including turbofan disassembly and selection. The final check resolves the first image under the title and checks its bytes and size. Visual inspection covered the engine, visible controls and absence of desktop or browser chrome. Browser coverage was limited to headless Chromium.
