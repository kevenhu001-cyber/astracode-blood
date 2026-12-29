import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { extractZCodeThemes, colorToCss } from '../src/cssTokens.mjs';
import { mapTailwindClasses } from '../src/tailwind.mjs';
import { parseTsxFile } from '../src/tsxAst.mjs';
import { generateBloodButton } from '../src/componentBloodgen.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));

function test(name, fn) {
  try {
    fn();
    console.log(`ok ${name}`);
  } catch (error) {
    console.error(`not ok ${name}`);
    console.error(error);
    process.exitCode = 1;
  }
}

test('css token extraction resolves vars hex rgba and color-mix', () => {
  const css = `
    @theme {
      --color-background: #f8f8f8;
      --color-border: rgba(13, 13, 13, 0.1);
      --color-mixed: color-mix(in srgb, #ff0000 50%, transparent);
    }
    .theme-zai-dark {
      --color-background: #161616;
    }
  `;
  const { themes, unsupported } = extractZCodeThemes(css);
  assert.equal(colorToCss(themes.defaultLight.resolved['color-background']), '#f8f8f8');
  assert.equal(colorToCss(themes.zaiDark.resolved['color-background']), '#161616');
  assert.equal(colorToCss(themes.defaultLight.resolved['color-border']), 'rgba(13, 13, 13, 0.1)');
  assert.equal(themes.defaultLight.resolved['color-mixed'][3], 0.5);
  assert.equal(themes.defaultLight.resolved['color-mixed'][0], 255);
  assert.equal(themes.defaultLight.resolved['color-mixed'][1], 0);
  assert.equal(unsupported.length, 0);
});

test('tailwind mapper converts layout dimensions states and custom font tokens', () => {
  const mapped = mapTailwindClasses('flex h-7 items-center gap-1 rounded-lg bg-card px-2.5 text-ui-base hover:bg-primary/80');
  assert.equal(mapped.style.height, 28);
  assert.equal(mapped.style.gap, 4);
  assert.equal(mapped.style.borderRadius, 8);
  assert.equal(mapped.style.padding.x, 10);
  assert.equal(mapped.style.fontSizeToken, 'text-ui-base');
  assert.equal(mapped.style.background.token, 'card');
  assert.equal(mapped.style.states.hover.background.alpha, 0.8);
  assert.deepEqual(mapped.unsupported, []);
});

test('TSX parser extracts component tree and cva variants through TypeScript AST', () => {
  const parsed = parseTsxFile(path.join(here, 'fixtures/simple.tsx'));
  assert.equal(parsed.components.length, 1);
  assert.equal(parsed.components[0].name, 'Example');
  assert.equal(parsed.components[0].root.tag, 'div');
  assert.equal(parsed.cvaDefinitions.length, 1);
  assert.equal(parsed.cvaDefinitions[0].variants.length, 2);
  assert.equal(parsed.cvaDefinitions[0].variants[0].values.ghost, 'text-foreground hover:bg-hover');
});

test('button Blood generation preserves cva dimensions and hover tokens', () => {
  const ir = {
    cvaDefinitions: [{
      name: 'buttonVariants',
      base: 'inline-flex rounded-md border text-ui-base',
      baseMapped: mapTailwindClasses('inline-flex rounded-md border text-ui-base'),
      variants: [
        { group: 'variant', values: {
          default: { raw: 'bg-primary text-primary-foreground hover:bg-primary/80', mapped: mapTailwindClasses('bg-primary text-primary-foreground hover:bg-primary/80') },
          secondary: { raw: 'bg-secondary text-foreground hover:bg-secondary/80', mapped: mapTailwindClasses('bg-secondary text-foreground hover:bg-secondary/80') },
        } },
        { group: 'size', values: {
          default: { raw: 'h-7 gap-1 px-2 text-ui-base', mapped: mapTailwindClasses('h-7 gap-1 px-2 text-ui-base') },
          lg: { raw: 'h-8 rounded-lg px-2.5', mapped: mapTailwindClasses('h-8 rounded-lg px-2.5') },
        } },
      ],
    }],
  };
  const generated = generateBloodButton(ir, { repository: 'test', commit: 'fixture' });
  assert.match(generated.source, /height: 28\.0/);
  assert.match(generated.source, /pad_x: 8\.0/);
  assert.match(generated.source, /z\.primary\.with_alpha\(0\.8\)/);
  assert.match(generated.source, /if size == "lg"/);
  assert.equal(generated.report.length, 0);
});
