import fs from 'node:fs';
import path from 'node:path';

function bloodEscape(text) {
  return text.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\$/g, '$$$$').replace(/\n/g, '\\n');
}

export function adaptSkillCreatorMarkdown(source) {
  return source
    .replaceAll('local ZCode skills', 'local Astracode skills')
    .replaceAll('ZCode discovers skills', 'Astracode discovers skills')
    .replaceAll('`.zcode/skills`', '`.astra/skills`')
    .replaceAll('`<project>/.zcode/skills/<name>/SKILL.md`', '`<project>/.astra/skills/<name>/SKILL.md`')
    .replaceAll('`~/.zcode/skills/<name>/SKILL.md`', '`~/.astracode/skills/<name>/SKILL.md`')
    .replaceAll('ZCode loads skills', 'Astracode loads skills')
    .replaceAll('where ZCode can discover it', 'where Astracode can discover it')
    .replaceAll('In a fresh ZCode turn', 'In a fresh Astracode turn')
    .replaceAll('use `/skill <name> <prompt>` to force-load it', 'mention `$<name>` to force-load it')
    .replaceAll('ZCode does not currently spawn', 'Astracode does not currently spawn');
}

export function writeGeneratedSkillCreator(zcodeRoot, bloodOut) {
  const sourcePath = path.join(zcodeRoot, 'apps/zcode-cli/packages/skill-creator-plugin/skills/skill-creator/SKILL.md');
  const source = fs.readFileSync(sourcePath, 'utf8');
  const adapted = adaptSkillCreatorMarkdown(source);
  const lines = [
    '// Generated from ZCode skill-creator SKILL.md, adapted only for Astracode paths and invocation syntax.',
    '// Source: apps/zcode-cli/packages/skill-creator-plugin/skills/skill-creator/SKILL.md (Apache-2.0).',
    '// Regenerate with tools/zcode-ui-port/src/generateSkillCreator.mjs.',
    'pub fn zcode_skill_creator_markdown() -> str {',
    '    let out = ""',
  ];
  for (const line of adapted.split(/(?<=\n)/)) {
    lines.push(`    out.push("${bloodEscape(line)}")`);
  }
  lines.push('    out', '}', '');
  fs.mkdirSync(path.dirname(bloodOut), { recursive: true });
  fs.writeFileSync(bloodOut, `${lines.join('\n')}\n`);
  return { sourcePath, outputPath: bloodOut, sourceLines: adapted.split('\n').length, sourceBytes: Buffer.byteLength(adapted) };
}
