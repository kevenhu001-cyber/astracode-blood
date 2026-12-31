#!/usr/bin/env python3
import subprocess,time,re,sys,json,os
from PIL import Image
HOME='/tmp/appearance-probe/home'
CONFIG=HOME+'/config.json'

def sh(args):
    return subprocess.run(args,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
def wininfo():
    out=subprocess.run(['xdotool','search','--name','Astracode','getwindowgeometry','--shell'],text=True,capture_output=True).stdout
    vals=dict(re.findall(r'(X|Y|WIDTH|HEIGHT)=(\d+)',out))
    return int(vals['X']),int(vals['Y'])
def click(x,y):
    wx,wy=wininfo(); sh(['xdotool','mousemove',str(wx+round(x)),str(wy+round(y)),'mousedown','1']); time.sleep(.05); sh(['xdotool','mouseup','1']); time.sleep(.45)
def key(seq):
    sh(['xdotool','key',seq]); time.sleep(.25)
def type_text(text):
    sh(['xdotool','type','--delay','8',text]); time.sleep(.2)
def config():
    return json.load(open(CONFIG))
def capture(name):
    wid=subprocess.run(['xdotool','search','--name','Astracode'],text=True,capture_output=True).stdout.strip().splitlines()[-1]
    sh(['import','-window',wid,'/tmp/'+name])

results=[]
def check(name,cond,detail=''):
    results.append((name,bool(cond),detail))

def launch_and_open_appearance():
    subprocess.run(['python3','/home/ubuntu/repos/astracode-blood/tools/zcode-ui-port/validation/probe_blood_appearance_fixture.py'],stdout=subprocess.DEVNULL)
    time.sleep(2.0)
    sh(['xdotool','search','--name','Astracode','windowactivate','--sync'])
    time.sleep(.2)
    win=subprocess.run(['xdotool','search','--name','Astracode'],text=True,capture_output=True).stdout.strip().splitlines()[-1]
    sh(['xdotool','windowsize',win,'1280','1400'])
    time.sleep(.5)
    wx,wy=wininfo()
    sh(['xdotool','key','ctrl+comma'])
    time.sleep(.8)
    sh(['xdotool','mousemove',str(wx+129),str(wy+234),'mousedown','1'])
    time.sleep(.06); sh(['xdotool','mouseup','1'])
    time.sleep(1.2)

def ui_input_center(base):
    title_line_height=(base+16.0)*1.2
    header_height=(base+2.0)*1.5+4.0+24.0
    card_y=53.0+title_line_height+32.0+header_height+12.0
    row_height=base*1.625+4.0+24.0+24.0
    return card_y+1.0+row_height+1.0+row_height/2.0

launch_and_open_appearance()
capture('appearance-default.png')

def first_line_ink_metrics(path):
    img=Image.open(path).convert('RGB')
    bg=(248,248,248)
    pts=[]
    for yy in range(978,998):
        for xx in range(400,700):
            if img.getpixel((xx,yy))!=bg and sum(img.getpixel((xx,yy)))<730:
                pts.append((xx,yy))
    if not pts:return (0,0)
    return (max(x for x,_ in pts)-min(x for x,_ in pts)+1,len(pts))

def first_line_ink_bbox(path):
    img=Image.open(path).convert('RGB')
    bg=(248,248,248)
    pts=[]
    for yy in range(982,997):
        for xx in range(368,700):
            c=img.getpixel((xx,yy))
            if sum(abs(c[i]-bg[i]) for i in range(3))>45:
                pts.append((xx,yy))
    if not pts:return None
    return (min(x for x,_ in pts),max(x for x,_ in pts))

# Open the app theme select and choose Light. Selected index 1 (Dark) aligns item 2 with the trigger;
# the third item is Light.
click(1070,223)
capture('appearance-menu-app-open.png')
click(1050,243)
time.sleep(.5)
check('app theme select persists light',config().get('theme')=='light',config().get('theme','missing'))
capture('appearance-light-interface.png')

# Reopen while Light is selected (index 2), then choose Dark (second item).
click(1070,223)
click(1050,194)
time.sleep(.5)
check('app theme select persists dark',config().get('theme')=='dark',config().get('theme','missing'))

# Change the light code theme to GitHub Dark through the real select menu.
click(1070,472)
capture('appearance-menu-light-code-open.png')
click(1050,490)
time.sleep(.5)
check('light code theme persists selection',config().get('code_light_theme')=='github-dark',config().get('code_light_theme','missing'))
capture('appearance-light-card-dark-theme.png')
# Restore GitHub Light: selected index is now 1, first item center is one item above the trigger-aligned item.
click(1070,472)
click(1050,438)
time.sleep(.5)
check('light code theme restores github light',config().get('code_light_theme')=='github-light',config().get('code_light_theme','missing'))

# Toggle both switches and verify real persistence.
click(1150,623)
check('line numbers switch persists false',config().get('code_show_line_numbers') is False,str(config().get('code_show_line_numbers')))
time.sleep(.5)
capture('appearance-no-line-numbers.png')
no_line_bbox=first_line_ink_bbox('/tmp/appearance-no-line-numbers.png')
check('hidden line numbers match upstream first-line geometry',no_line_bbox is not None and abs(no_line_bbox[0]-375)<=1 and no_line_bbox[1]==626,str(no_line_bbox))
click(1150,623)
check('line numbers switch restores true',config().get('code_show_line_numbers') is True,str(config().get('code_show_line_numbers')))
click(1150,699)
check('wrap switch persists true',config().get('code_wrap_long_lines') is True,str(config().get('code_wrap_long_lines')))
click(1150,699)
check('wrap switch restores false',config().get('code_wrap_long_lines') is False,str(config().get('code_wrap_long_lines')))

# Exercise real numeric editing and clamping through keyboard focus. Values restore to defaults.
click(1100,299)
key('ctrl+a'); type_text('18'); key('Return')
time.sleep(.7)
check('ui font size commits 18',config().get('ui_font_size_px')==18,str(config().get('ui_font_size_px')))
time.sleep(.3)
capture('appearance-ui-font-18.png')
click(1100,ui_input_center(18))
key('ctrl+a'); type_text('14'); key('Return')
time.sleep(.7)
check('ui font size restores 14',config().get('ui_font_size_px')==14,str(config().get('ui_font_size_px')))

click(1100,775)
key('ctrl+a'); type_text('16'); key('Return')
time.sleep(.7)
check('code font size commits 16',config().get('code_font_size_px')==16,str(config().get('code_font_size_px')))
time.sleep(.3)
capture('appearance-code-font-16.png')
default_metrics=first_line_ink_metrics('/tmp/appearance-default.png')
font16_metrics=first_line_ink_metrics('/tmp/appearance-code-font-16.png')
check('code font size 16 visibly enlarges preview ink',font16_metrics[0]>default_metrics[0] and font16_metrics[1]>default_metrics[1],f'{default_metrics} -> {font16_metrics}')
check('code font size 16 matches upstream horizontal clipping width',abs(font16_metrics[0]-282)<=1,f'{font16_metrics[0]} vs 282')
img_default=Image.open('/tmp/appearance-default.png').convert('RGB')
img_16=Image.open('/tmp/appearance-code-font-16.png').convert('RGB')
check('code font size 16 keeps upstream fixed 20px line grid',img_default.getpixel((500,968))==img_16.getpixel((500,968)) and img_default.getpixel((500,978))==img_16.getpixel((500,978)),f'{img_default.getpixel((500,968))}/{img_16.getpixel((500,968))} {img_default.getpixel((500,978))}/{img_16.getpixel((500,978))}')
click(1100,775)
key('ctrl+a'); type_text('99'); key('Return')
time.sleep(.7)
check('code font size clamps to upstream max 20',config().get('code_font_size_px')==20,str(config().get('code_font_size_px')))
click(1100,775)
key('ctrl+a'); type_text('12'); key('Return')
time.sleep(.7)
check('code font size restores 12',config().get('code_font_size_px')==12,str(config().get('code_font_size_px')))
click(1100,775)
key('ctrl+a'); type_text('-5'); key('Return')
time.sleep(.7)
check('negative code font size clamps to upstream min 12',config().get('code_font_size_px')==12,str(config().get('code_font_size_px')))
click(1100,775)
key('ctrl+a'); type_text('12'); key('Return')
time.sleep(.7)
check('code font size remains 12 after clamp case',config().get('code_font_size_px')==12,str(config().get('code_font_size_px')))

passed=sum(1 for _,ok,_ in results if ok)
print(f'appearance behavior {passed}/{len(results)} passed')
for name,ok,detail in results:
    print(('PASS' if ok else 'FAIL'),name,detail)
if passed != len(results): sys.exit(1)
