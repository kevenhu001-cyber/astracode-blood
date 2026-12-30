#!/usr/bin/env python3
"""Create the measurement-only ZCode skills fixture outside the upstream repository."""
import json
from pathlib import Path
import shutil

ZCODE_HOME = Path('/home/ubuntu/.zcode')
CONFIG = ZCODE_HOME / 'cli/config.json'
PLUGIN = Path('/tmp/zcode-skills-inline-measure-plugin')
USER_SKILL = ZCODE_HOME / 'skills/review-helper/SKILL.md'
EXTERNAL_SKILL = Path('/home/ubuntu/.claude/skills/zvisual-import/SKILL.md')


def main():
    shutil.rmtree(PLUGIN, ignore_errors=True)
    (PLUGIN / '.zcode-plugin').mkdir(parents=True)
    (PLUGIN / '.zcode-plugin/plugin.json').write_text(json.dumps({
        'name': 'zcode-skills-fixture',
        'version': '0.1.0',
        'description': 'Measurement fixture plugin for grouped skills',
        'skills': 'skills',
    }))
    plugin_skill = PLUGIN / 'skills/fixture-reviewer/SKILL.md'
    plugin_skill.parent.mkdir(parents=True)
    plugin_skill.write_text('---\nname: fixture-reviewer\ndescription: Plugin fixture review skill\n---\nUse the plugin fixture review workflow.\n')
    EXTERNAL_SKILL.parent.mkdir(parents=True, exist_ok=True)
    EXTERNAL_SKILL.write_text('---\nname: zvisual-import\ndescription: External import measurement fixture\nversion: 1.0\n---\nUse the external import measurement workflow.\n')
    USER_SKILL.parent.mkdir(parents=True, exist_ok=True)
    USER_SKILL.write_text('---\nname: review-helper\ndescription: Measure skill visuals\n---\nMeasure the skill visuals carefully. skillbodytoken\n')
    (ZCODE_HOME / 'cli').mkdir(parents=True, exist_ok=True)
    if CONFIG.exists():
        shutil.copy2(CONFIG, CONFIG.with_suffix('.json.skills-measure-backup'))
    official_cache = ZCODE_HOME / 'cli/plugins/cache/zcode-plugins-official'
    enabled = {}
    if official_cache.is_dir():
        for item in sorted(official_cache.iterdir()):
            if item.is_dir():
                enabled[f'{item.name}@zcode-plugins-official'] = False
    enabled['zcode-site@zcode-plugins-official'] = False
    CONFIG.write_text(json.dumps({
        'plugins': {
            'dirs': [str(PLUGIN)],
            'enabledPlugins': enabled,
        },
    }, indent=2))
    print(CONFIG)


if __name__ == '__main__':
    main()
