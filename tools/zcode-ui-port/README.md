# zcode-ui-port

Repeatable ZCode React/Tailwind → Blood native UI porting toolchain.

Pinned upstream is recorded in `upstream.json`. The tool never runs or embeds Electron/Chromium/WebView in the final client.

## Commands

```sh
npm install
npm test
npm run extract:tokens
npm run extract:component -- --file /home/ubuntu/repos/zcode/packages/ui/src/components/ui/button.tsx
```

Outputs:

- `desktop/zcode_tokens_generated.blood` — generated semantic themes.
- `desktop/zcode_button_generated.blood` — generated ZCode button variant/size spec.
- `tools/zcode-ui-port/intermediate/*.ir.json` — serializable UI intermediate representation.
- `tools/zcode-ui-port/reports/*.json` — conversion and unsupported-feature reports.

Generated files carry `@generated` headers and must not be edited by hand. Hand-written integration belongs in `desktop/main.blood` or a clearly named adapter module.

## Boundary

The TypeScript AST parser is used for TSX/cva extraction. The Tailwind mapper is intentionally explicit about unsupported utilities instead of silently dropping them. The current implementation is the first working stage of the porting pipeline, not a claim of complete React conversion.
