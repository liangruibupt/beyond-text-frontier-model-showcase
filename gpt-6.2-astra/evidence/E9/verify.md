# E9 verification

Run from the repository root:

```sh
cd gpt-6.2-astra && npm ci && npm test && npm run verify:browser
```

`commands.log` records all three commands and their exit codes. The browser suite opens the cases over `file://`. For the turbofan it checks camera presets, clipping, disassembly progress, part selection, flow paths and keyboard reset against viewer state. The cutaway screenshot comes from `output/playwright/side-cutaway.png`.

`usage.png` shows the README introduction rendered with GitHub’s Markdown API and local preview styling. The preview contained all 13 control rows. `controls.md` maps each row to the implementing code. Physical touch devices and browsers other than Chromium were outside this check.
