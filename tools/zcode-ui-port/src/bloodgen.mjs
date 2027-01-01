const COLOR_FIELDS = [
  ['background', 'color-background'],
  ['background_win_alt', 'color-background-win-alt'],
  ['background_alt', 'color-background-alt'],
  ['sidebar', 'color-sidebar'],
  ['panel', 'color-panel'],
  ['card', 'color-card'],
  ['popover', 'color-popover'],
  ['toast', 'color-toast'],
  ['input', 'color-input'],
  ['card_selected', 'color-card-selected'],
  ['input_focused', 'color-input-focused'],
  ['input_border', 'color-input-border'],
  ['input_border_hover', 'color-input-border-hover'],
  ['input_border_focused', 'color-input-border-focused'],
  ['brand', 'color-brand'],
  ['border', 'color-border'],
  ['border_hover', 'color-border-hover'],
  ['foreground', 'color-foreground'],
  ['foreground_subtle', 'color-foreground-subtle'],
  ['foreground_subtlest', 'color-foreground-subtlest'],
  ['primary', 'color-primary'],
  ['accent', 'color-accent'],
  ['primary_foreground', 'color-primary-foreground'],
  ['secondary', 'color-secondary'],
  ['hover', 'color-hover'],
  ['selected', 'color-selected'],
  ['menu', 'color-menu'],
  ['menu_hover', 'color-menu-hover'],
  ['tab', 'color-tab'],
  ['tab_active', 'color-tab-active'],
  ['surface', 'color-surface'],
  ['surface_hover', 'color-surface-hover'],
  ['remote_foreground_muted', 'color-remote-foreground-muted'],
  ['user_message_bubble', 'color-user-message-bubble'],
  ['destructive', 'color-destructive'],
  ['destructive_foreground', 'color-destructive-foreground'],
  ['destructive_surface', 'color-destructive-surface'],
  ['destructive_surface_foreground', 'color-destructive-surface-foreground'],
  ['warning', 'color-warning'],
  ['warning_foreground', 'color-warning-foreground'],
  ['success', 'color-success'],
  ['diff_added', 'color-diff-added'],
  ['diff_removed', 'color-diff-removed'],
  ['git_modified', 'color-git-modified'],
  ['git_added', 'color-git-added'],
  ['git_deleted', 'color-git-deleted'],
  ['git_renamed', 'color-git-renamed'],
  ['git_untracked', 'color-git-untracked'],
];


const WINDOW_COMPOSITE_FIELDS = [
  ['surface_on_window_alt', 'color-surface'],
  ['surface_hover_on_window_alt', 'color-surface-hover'],
  ['border_on_window_alt', 'color-border'],
];

const BACKGROUND_COMPOSITE_FIELDS = [
  ['surface_on_background', 'color-surface'],
  ['surface_hover_on_background', 'color-surface-hover'],
  ['hover_on_background', 'color-hover'],
];

const TEXT_LINE_HEIGHT_FIELDS = [
  ['text_ui_settings_title_line_height', 'text-ui-settings-title', 'text-ui-settings-title--line-height'],
  ['text_ui_settings_title_lg_line_height', 'text-ui-settings-title-lg', 'text-ui-settings-title-lg--line-height'],
];

const TEXT_FIELDS = [
  ['text_ui_settings_title', 'text-ui-settings-title'],
  ['text_ui_settings_title_lg', 'text-ui-settings-title-lg'],
  ['text_ui_xl', 'text-ui-xl'],
  ['text_ui_lg', 'text-ui-lg'],
  ['text_ui_base', 'text-ui-base'],
  ['text_ui_caption', 'text-ui-caption'],
  ['text_ui_sm', 'text-ui-sm'],
  ['text_ui_xs', 'text-ui-xs'],
];

function bloodColor([r, g, b, a]) {
  const alpha = Number(a.toFixed(4));
  const alphaText = Number.isInteger(alpha) ? `${alpha}.0` : `${alpha}`;
  return `ui.Color.srgb(${r}u8, ${g}u8, ${b}u8, ${alphaText})`;
}

function compositeOverWindow(fg, bg) {
  if (!Array.isArray(fg) || !Array.isArray(bg)) return null;
  const alpha = fg[3];
  const outAlpha = alpha + bg[3] * (1 - alpha);
  if (outAlpha <= 0) return [0, 0, 0, 0];
  return [
    Math.floor((fg[0] * alpha + bg[0] * bg[3] * (1 - alpha)) / outAlpha),
    Math.floor((fg[1] * alpha + bg[1] * bg[3] * (1 - alpha)) / outAlpha),
    Math.floor((fg[2] * alpha + bg[2] * bg[3] * (1 - alpha)) / outAlpha),
    1,
  ];
}

function missingColor(field, token, themeName, report) {
  report.push({ theme: themeName, field, token, reason: 'semantic token missing or unresolved; generated as transparent sentinel' });
  return 'ui.Color.srgb(255u8, 0u8, 255u8, 0.0)';
}

function resolveUiSize(raw) {
  if (!raw) return null;
  if (raw === 'var(--ui-font-size)') return 14.0;
  const calc = raw.match(/^calc\(var\(--ui-font-size\)\s*([+-])\s*([0-9.]+)px\)$/);
  if (calc) return 14.0 + (calc[1] === '+' ? 1 : -1) * parseFloat(calc[2]);
  const px = raw.match(/^([0-9.]+)px$/);
  if (px) return parseFloat(px[1]);
  return null;
}

function resolveUiLineHeight(raw, fontSize) {
  if (!raw || fontSize == null) return null;
  const numeric = raw.match(/^([0-9.]+)$/);
  if (numeric) return fontSize * parseFloat(numeric[1]);
  const ratioCalc = raw.match(/^calc\(([0-9.]+)\s*\/\s*([0-9.]+)\)$/);
  if (ratioCalc) return fontSize * (parseFloat(ratioCalc[1]) / parseFloat(ratioCalc[2]));
  const px = raw.match(/^([0-9.]+)px$/);
  if (px) return parseFloat(px[1]);
  return null;
}

export function generateBloodTokens(themes, upstream) {
  const report = [];
  const structFields = [];
  for (const [field] of COLOR_FIELDS) structFields.push(`    pub ${field}: ui.Color = ui.Color.srgb(0u8, 0u8, 0u8, 0.0)`);
  for (const [field] of WINDOW_COMPOSITE_FIELDS) structFields.push(`    pub ${field}: ui.Color = ui.Color.srgb(0u8, 0u8, 0u8, 0.0)`);
  for (const [field] of BACKGROUND_COMPOSITE_FIELDS) structFields.push(`    pub ${field}: ui.Color = ui.Color.srgb(0u8, 0u8, 0u8, 0.0)`);
  for (const [field] of TEXT_FIELDS) structFields.push(`    pub ${field}: f32 = 14.0`);
  for (const [field] of TEXT_LINE_HEIGHT_FIELDS) structFields.push(`    pub ${field}: f32 = 21.0`);

  const emitTheme = (fnName, themeName) => {
    const theme = themes[themeName];
    if (!theme) throw new Error(`missing extracted theme ${themeName}`);
    const entries = [];
    for (const [field, token] of COLOR_FIELDS) {
      const color = theme.resolved[token];
      entries.push(`        ${field}: ${Array.isArray(color) ? bloodColor(color) : missingColor(field, token, themeName, report)}`);
    }
    for (const [field, token] of WINDOW_COMPOSITE_FIELDS) {
      const color = compositeOverWindow(theme.resolved[token], theme.resolved['color-background-win-alt']);
      entries.push(`        ${field}: ${Array.isArray(color) ? bloodColor(color) : missingColor(field, `${token}-on-window-alt`, themeName, report)}`);
    }
    for (const [field, token] of BACKGROUND_COMPOSITE_FIELDS) {
      const color = compositeOverWindow(theme.resolved[token], theme.resolved['color-background']);
      entries.push(`        ${field}: ${Array.isArray(color) ? bloodColor(color) : missingColor(field, `${token}-on-background`, themeName, report)}`);
    }
    const resolvedTextSizes = {};
    for (const [field, token] of TEXT_FIELDS) {
      const size = resolveUiSize(theme.resolved[token]);
      resolvedTextSizes[token] = size;
      if (size == null) report.push({ theme: themeName, field, token, raw: theme.resolved[token], reason: 'unsupported font-size expression; using 14px fallback' });
      entries.push(`        ${field}: ${(size ?? 14.0).toFixed(1)}`);
    }
    for (const [field, sizeToken, lineHeightToken] of TEXT_LINE_HEIGHT_FIELDS) {
      const lineHeight = resolveUiLineHeight(theme.resolved[lineHeightToken], resolvedTextSizes[sizeToken]);
      if (lineHeight == null) report.push({ theme: themeName, field, token: lineHeightToken, raw: theme.resolved[lineHeightToken], reason: 'unsupported line-height expression; using 1.5x font-size fallback' });
      entries.push(`        ${field}: ${(lineHeight ?? (resolvedTextSizes[sizeToken] ?? 14.0) * 1.5).toFixed(1)}`);
    }
    return `pub fn ${fnName}() -> ZCodeTheme {\n    ZCodeTheme {\n${entries.join(',\n')}\n    }\n}\n`;
  };

  const source = `// @generated by tools/zcode-ui-port. Do not edit by hand.
// Source: ${upstream.repository} @ ${upstream.commit}
// License: ZCode first-party source is Apache-2.0; see tools/zcode-ui-port/upstream.json.
namespace desktop

pub struct ZCodeTheme {
${structFields.join('\n')}
}

${emitTheme('zcode_theme_zai_light', 'zaiLight')}
${emitTheme('zcode_theme_zai_dark', 'zaiDark')}
${emitTheme('zcode_theme_default_light', 'defaultLight')}
${emitTheme('zcode_theme_default_dark', 'defaultDark')}
`;
  return { source, report };
}
