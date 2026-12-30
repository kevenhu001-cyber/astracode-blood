#!/usr/bin/env python3
import json,sys,math
browser=json.load(open(sys.argv[1])); blood=json.load(open(sys.argv[2]))
checks=[]
def add(name,actual,expected,tol=0.0):
    diff=actual-expected
    checks.append({'name':name,'actual':actual,'expected':expected,'diff':diff,'pass':abs(diff)<=tol})
# Fixed ZCode CSS contract and active 1280x800/sidebar-264 desktop layout.
add('panel_outer_height',blood['panel']['height'],browser['panel']['height'],0.0)
add('panel_outer_width_active_desktop',blood['panel']['width'],968,0.0)
add('first_glyph_content_inset',blood['first_glyph_relative_left'],browser['first_glyph_relative_left'],1.5)
add('raster_text_group_count',blood['group_count'],browser['group_count'],0.0)
# Weighted glyph centers vary slightly by host font rasterization, but line-box structure must match.
for i,expected in enumerate(browser['relative_text_centers']):
    if i < len(blood['relative_text_centers']):
        add(f'text_group_{i+1}_relative_center',blood['relative_text_centers'][i],expected,2.0)
if len(blood['command_pitches'])>=2:
    add('command_line_pitch_1',blood['command_pitches'][0],browser['command_pitches'][0],1.2)
    add('command_line_pitch_2',blood['command_pitches'][1],browser['command_pitches'][1],1.2)
if len(blood['output_pitches'])>=4:
    for i in range(4):
        add(f'output_line_pitch_{i+1}',blood['output_pitches'][i],browser['output_pitches'][i],1.2)
fill=blood['border_samples'].get('fill_center')
border=blood['border_samples'].get('top_center')
checks.append({'name':'panel_fill_exact','actual':fill,'expected':[32,32,32],'diff':None,'pass':fill==[32,32,32]})
checks.append({'name':'panel_border_srgb_composite','actual':border,'expected':[54,54,54],'diff':None,'pass':border==[54,54,54]})
passed=sum(1 for c in checks if c['pass'])
out={'passed':passed,'total':len(checks),'checks':checks}
json.dump(out,sys.stdout,indent=2);sys.stdout.write('\n')
sys.exit(0 if passed==len(checks) else 1)
