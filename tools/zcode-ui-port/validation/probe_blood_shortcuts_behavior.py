import json, os, re, signal, subprocess, sys, time
from pathlib import Path
import numpy as np
from PIL import Image
sys.path.insert(0, str(Path(__file__).parent))
import validate_shortcuts_static as vs

os.environ['DISPLAY']=os.environ.get('ASTRACODE_XDISPLAY',os.environ.get('DISPLAY',':0'))

ROOT=Path('/home/ubuntu/repos/astracode-blood')
OUT=Path('/tmp/shortcuts-behavior'); OUT.mkdir(exist_ok=True)

def run(args, **kw): return subprocess.run(args, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, **kw)
def cap(args): return subprocess.run(args,text=True,capture_output=True)
def window():
    wid=cap(['xdotool','search','--name','Astracode']).stdout.strip().splitlines()[-1]
    out=cap(['xdotool','search','--name','Astracode','getwindowgeometry','--shell']).stdout
    vals=dict(re.findall(r'(X|Y|WIDTH|HEIGHT)=(\d+)',out))
    return wid,int(vals['X']),int(vals['Y'])
def shot(wid,name):
    path=OUT/name
    run(['import','-window',wid,str(path)])
    return path
def click(wx,wy,lx,ly):
    run(['xdotool','mousemove',str(wx+lx),str(wy+ly),'mousedown','1'])
    time.sleep(.05); run(['xdotool','mouseup','1'])
def key(name): run(['xdotool','key',name])
def type_text(text): run(['xdotool','type','--delay','12',text])
def config(): return json.loads((Path('/tmp/shortcuts-probe/home/config.json')).read_text())
def crop(path,box): return Image.open(path).convert('RGB').crop(box)
def diff(a,b):
    if a.size != b.size: return 999999
    aa=np.asarray(a); bb=np.asarray(b)
    return int(np.any(aa != bb, axis=2).sum())

def exact_run_length(im, horizontal, fixed, start, end, color):
    best=0; cur=0
    for v in range(start,end):
        p=im.getpixel((v,fixed)) if horizontal else im.getpixel((fixed,v))
        if p==color:
            cur+=1; best=max(best,cur)
        else:
            cur=0
    return best

def exact_components(path,color,box):
    im=Image.open(path).convert('RGB')
    return vs.components(im,color,*box)

def filtered_table(path):
    im=Image.open(path).convert('RGB')
    rows=[]
    for y in range(160,390):
        if vs.row_count(im,y,vs.BORDER)>700: rows.append(y)
    flat=[]
    for y in rows:
        if not flat or y>flat[-1]+1: flat.append(y)
    return flat

checks=[]
def check(name,ok,detail=''):
    checks.append({'name':name,'ok':bool(ok),'detail':detail})
    print(('ok ' if ok else 'not ok ')+name+((' - '+str(detail)) if detail else ''))

# Fresh real desktop fixture.
subprocess.run(['python3',str(ROOT/'tools/zcode-ui-port/validation/probe_blood_shortcuts_fixture.py')],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
time.sleep(2.0)
wid,wx,wy=window()
run(['xdotool','windowsize',wid,'1280','1400'])
run(['xdotool','windowmove',wid,'0','0'])
run(['xdotool','windowactivate',wid]); run(['xdotool','windowfocus',wid])
time.sleep(.8)
wid,wx,wy=window()

# Default CmdOrCtrl+, is dynamically resolved and opens Settings.
key('ctrl+comma')
time.sleep(1.0)
initial=shot(wid,'shortcuts-open-settings.png')
initial_im=Image.open(initial).convert('RGB')
check('default Ctrl+, opens settings dynamically',sum(1 for yy in range(80,800) if initial_im.getpixel((268,yy))==(64,64,64))>500,'settings sidebar border visible')

# Navigate to Keyboard Shortcuts (fourth visible Astracode settings item).
click(wx,wy,129,300)
time.sleep(1.7)
page=shot(wid,'shortcuts-initial.png')
feat=vs.features(page)
check('shortcut table detected at ZCode origin',feat['table']['left']==351 and feat['table']['top']==181,feat['table'])
check('first two row separators match ZCode rhythm',feat['table']['header_sep']==224 and feat['table']['first_sep']==313 and feat['table']['second_sep']==367,feat['table'])
check('reset initially disabled through empty overrides',config().get('shortcut_bindings',{})=={},config().get('shortcut_bindings'))

# Effective command shortcuts remain live while the settings modal is open.
settings_dark=Image.open(page).convert('RGB').getpixel((500,100))
key('ctrl+shift+l')
time.sleep(.8)
settings_light=shot(wid,'shortcuts-settings-light-via-shortcut.png')
light_px=Image.open(settings_light).convert('RGB').getpixel((500,100))
check('theme shortcut executes while settings modal is open',max(abs(light_px[i]-settings_dark[i]) for i in range(3))>50,{'before':settings_dark,'after':light_px})
key('ctrl+shift+l')
time.sleep(.8)
settings_dark_again=shot(wid,'shortcuts-settings-dark-restored.png')
dark_px=Image.open(settings_dark_again).convert('RGB').getpixel((500,100))
check('theme shortcut toggles back before visual measurements',max(abs(dark_px[i]-settings_dark[i]) for i in range(3))<=3,{'expected':settings_dark,'actual':dark_px})

# Text search filters rows, and the clear button restores the full table.
click(wx,wy,1040,139)
time.sleep(.2)
type_text('toggle sidebar')
time.sleep(.55)
search=shot(wid,'shortcuts-text-search.png')
search_rows=filtered_table(search)
check('text search filters to one row',len(search_rows)>=3 and search_rows[2]-search_rows[1]==54 and not any(y-search_rows[2] in (53,54,55) for y in search_rows[3:]),search_rows)
click(wx,wy,1139,139)
time.sleep(.55)
restored=shot(wid,'shortcuts-search-restored.png')
restored_table=vs.detect_table(Image.open(restored).convert('RGB'))
check('clearing text search restores row rhythm',restored_table['first_sep']==313 and restored_table['second_sep']==367,restored_table)

# Arm key-combination search, capture Ctrl+Shift+M, and verify it filters Open Model Menu.
click(wx,wy,1167,139)
time.sleep(.25)
key('ctrl+shift+m')
time.sleep(1.2)
key_search=shot(wid,'shortcuts-key-search.png')
key_rows=filtered_table(key_search)
check('key-combination search filters matching command',len(key_rows)>=3 and key_rows[2]-key_rows[1]==54 and not any(y-key_rows[2] in (53,54,55) for y in key_rows[3:]),key_rows)
# Clear the captured key search through the real X action.
click(wx,wy,1139,139)
time.sleep(.8)
after_key_clear=shot(wid,'shortcuts-key-clear.png')
clear_table=vs.detect_table(Image.open(after_key_clear).convert('RGB'))
check('key-search X clears captured filter',clear_table['first_sep']==313,clear_table)

# Record a replacement for Open Command Center's first binding.
click(wx,wy,725,251)
time.sleep(1.0)
recording=shot(wid,'shortcuts-recording.png')
recording_rows=filtered_table(recording)
check('empty recorder expands first row to upstream 120px rhythm',len(recording_rows)>=3 and recording_rows[2]-recording_rows[1]==120,recording_rows)
capture_boxes=[c for c in exact_components(recording,(34,34,34),(720,230,930,270)) if 160<=c['x1']-c['x0']+1<=190 and 22<=c['y1']-c['y0']+1<=28]
check('empty recorder capture chip matches upstream position size and fill',bool(capture_boxes) and abs(capture_boxes[0]['x0']-731)<=2 and abs(capture_boxes[0]['y0']-237)<=2 and abs((capture_boxes[0]['x1']-capture_boxes[0]['x0']+1)-174)<=3,capture_boxes[:1])
key('x')
time.sleep(.65)
invalid=shot(wid,'shortcuts-invalid-bare-key.png')
invalid_rows=filtered_table(invalid)
check('bare-key invalid recorder matches upstream 108px first-row rhythm',len(invalid_rows)>=3 and invalid_rows[2]-invalid_rows[1]==108,invalid_rows)
invalid_im=Image.open(invalid).convert('RGB')
invalid_error_pixels=sum(1 for yy in range(260,292) for xx in range(700,1040) if invalid_im.getpixel((xx,yy))==(255,92,92))
check('bare-key invalid error uses upstream destructive color',invalid_error_pixels>0,invalid_error_pixels)
check('bare-key invalid capture does not persist',config().get('shortcut_bindings',{})=={},config().get('shortcut_bindings',{}))
key('ctrl+shift+x')
time.sleep(.85)
rebound=shot(wid,'shortcuts-rebound.png')
expected=['CmdOrCtrl+Shift+x','CmdOrCtrl+Shift+p']
check('recording Ctrl+Shift+X persists row-level replacement',config().get('shortcut_bindings',{}).get('openCommandCenter')==expected,config().get('shortcut_bindings',{}).get('openCommandCenter'))

# A physically duplicate key on the same command is rejected, and Escape cancels the live recorder.
click(wx,wy,783,275)
time.sleep(.3)
key('ctrl+shift+x')
time.sleep(.55)
duplicate=shot(wid,'shortcuts-duplicate.png')
duplicate_im=Image.open(duplicate).convert('RGB')
duplicate_error_pixels=sum(1 for yy in range(265,310) for xx in range(700,1040) if duplicate_im.getpixel((xx,yy))==(255,92,92))
check('same-command physical duplicate shows destructive error',duplicate_error_pixels>0,duplicate_error_pixels)
check('same-command physical duplicate leaves bindings unchanged',config().get('shortcut_bindings',{}).get('openCommandCenter')==expected,config().get('shortcut_bindings',{}).get('openCommandCenter'))
key('Escape')
time.sleep(.55)
check('Escape cancel leaves duplicate-rejected bindings unchanged',config().get('shortcut_bindings',{}).get('openCommandCenter')==expected,config().get('shortcut_bindings',{}).get('openCommandCenter'))

# Existing shortcut execution is suppressed during recording. Ctrl+Shift+L is the live theme
# toggle command; while armed it must be captured as data and must not switch the theme.
click(wx,wy,1040,139); time.sleep(.15)
key('ctrl+a'); time.sleep(.05); type_text('toggle sidebar')
time.sleep(.45)
click(wx,wy,725,251)
time.sleep(.3)
key('ctrl+shift+l')
time.sleep(.75)
check('recording suppresses existing theme shortcut execution',config().get('theme')=='dark',config().get('theme'))
check('occupied live shortcut capture does not overwrite target',config().get('shortcut_bindings',{}).get('toggleSidebar') is None,config().get('shortcut_bindings',{}).get('toggleSidebar'))

# That same capture is an occupied app binding: it is rejected with a conflict instead of overwriting either command.
conflict=shot(wid,'shortcuts-conflict.png')
conflict_rows=filtered_table(conflict)
check('single-binding conflict recorder expands row by upstream shell delta',len(conflict_rows)>=3 and conflict_rows[2]-conflict_rows[1]==97,conflict_rows)
conflict_im=Image.open(conflict).convert('RGB')
conflict_error_pixels=sum(1 for y in range(250,330) for x in range(700,1040) if conflict_im.getpixel((x,y))==(255,92,92))
check('conflict error uses upstream destructive color',conflict_error_pixels>0,conflict_error_pixels)
conflict_capture_boxes=[c for c in exact_components(conflict,(34,34,34),(720,230,850,270)) if 96<=c['x1']-c['x0']+1<=110 and 24<=c['y1']-c['y0']+1<=28]
check('conflict capture chip matches upstream preview position size',bool(conflict_capture_boxes) and abs(conflict_capture_boxes[0]['x0']-731)<=2 and abs(conflict_capture_boxes[0]['y0']-237)<=2,conflict_capture_boxes[:1])
conflict_im=Image.open(conflict).convert('RGB')
steal_top=exact_run_length(conflict_im,True,289,700,1040,(45,45,45))
steal_bottom=exact_run_length(conflict_im,True,308,700,1040,(45,45,45))
steal_left=exact_run_length(conflict_im,False,707,289,309,(45,45,45))
steal_right_edge=conflict_im.getpixel((1025,298))!=(22,22,22)
# Rounded corners shorten the solid edge runs; 312+7px and 14+6px reconstruct the 319×20 border box.
steal_metrics={'top':steal_top,'bottom':steal_bottom,'left':steal_left,'right_edge':steal_right_edge}
check('conflict steal button matches upstream shell width and position',abs((steal_top+7)-319)<=3 and abs((steal_bottom+7)-319)<=3 and abs((steal_left+6)-20)<=2 and steal_right_edge,steal_metrics)
check('occupied capture leaves target command unchanged',config().get('shortcut_bindings',{}).get('toggleSidebar') is None,config().get('shortcut_bindings',{}).get('toggleSidebar'))
check('occupied capture leaves owner command unchanged',config().get('shortcut_bindings',{}).get('switchTheme') is None,config().get('shortcut_bindings',{}).get('switchTheme'))
# The recorder remains live after a conflict; pressing a new valid combination replaces the row.
key('ctrl+shift+b')
time.sleep(.75)
check('post-conflict recapture persists replacement',config().get('shortcut_bindings',{}).get('toggleSidebar')==['CmdOrCtrl+Shift+b'],config().get('shortcut_bindings',{}).get('toggleSidebar'))

# Recreate the same occupied capture and use the visible steal confirmation. The loser becomes
# explicitly unassigned (empty array), matching upstream row-level steal semantics.
click(wx,wy,725,251)
time.sleep(.3)
key('ctrl+shift+l')
time.sleep(.65)
click(wx,wy,730,299)
time.sleep(.8)
check('steal confirmation applies replacement to target',config().get('shortcut_bindings',{}).get('toggleSidebar')==['CmdOrCtrl+Shift+l'],config().get('shortcut_bindings',{}).get('toggleSidebar'))
check('steal confirmation explicitly unassigns losing command',config().get('shortcut_bindings',{}).get('switchTheme')==[],config().get('shortcut_bindings',{}).get('switchTheme'))
click(wx,wy,725,251)
time.sleep(.3)
key('ctrl+shift+b')
time.sleep(.75)
check('post-steal target can be rebound again',config().get('shortcut_bindings',{}).get('toggleSidebar')==['CmdOrCtrl+Shift+b'],config().get('shortcut_bindings',{}).get('toggleSidebar'))

# Restore Toggle Sidebar default through recording Backspace.
click(wx,wy,725,251)
time.sleep(.25)
key('BackSpace')
time.sleep(.7)
check('recording Backspace removes override and restores default','toggleSidebar' not in config().get('shortcut_bindings',{}),config().get('shortcut_bindings',{}))

# Clear Toggle Sidebar explicitly through trash and verify unassigned empty-array semantics.
# With the search still filtering this command, trash is in the first row action column.
click(wx,wy,1138,257)
time.sleep(.65)
check('trash clear writes explicit empty override',config().get('shortcut_bindings',{}).get('toggleSidebar')==[],config().get('shortcut_bindings',{}).get('toggleSidebar'))
empty_row=shot(wid,'shortcuts-cleared-row.png')
click(wx,wy,730,251)
time.sleep(.25)
key('ctrl+shift+b')
time.sleep(.65)
check('unassigned placeholder records first binding by append semantics',config().get('shortcut_bindings',{}).get('toggleSidebar')==['CmdOrCtrl+Shift+b'],config().get('shortcut_bindings',{}).get('toggleSidebar'))

# Reset all requires confirmation and then removes every override.
click(wx,wy,1139,139)
time.sleep(.5)
click(wx,wy,438,139)
time.sleep(1.0)
reset_dialog=shot(wid,'shortcuts-reset-dialog.png')
reset_im=Image.open(reset_dialog).convert('RGB')
cancel_boxes=[c for c in exact_components(reset_dialog,(54,54,54),(560,720,730,790)) if c['x1']-c['x0']+1>80 and c['y1']-c['y0']+1>25]
confirm_boxes=[c for c in exact_components(reset_dialog,(255,92,92),(690,720,870,790)) if c['x1']-c['x0']+1>90 and c['y1']-c['y0']+1>25]
check('reset dialog cancel button matches shared upstream geometry',bool(cancel_boxes) and abs(cancel_boxes[0]['x0']-589)<=3 and abs(cancel_boxes[0]['y0']-734)<=3 and abs((cancel_boxes[0]['x1']-cancel_boxes[0]['x0']+1)-119)<=4 and abs((cancel_boxes[0]['y1']-cancel_boxes[0]['y0']+1)-36)<=4,cancel_boxes[:1])
check('reset dialog confirm button matches shared upstream geometry',bool(confirm_boxes) and abs(confirm_boxes[0]['x0']-716)<=3 and abs(confirm_boxes[0]['y0']-734)<=3 and abs((confirm_boxes[0]['x1']-confirm_boxes[0]['x0']+1)-128)<=4 and abs((confirm_boxes[0]['y1']-confirm_boxes[0]['y0']+1)-36)<=4,confirm_boxes[:1])
check('reset dialog overlay uses upstream black sixty-percent scrim',max(abs(reset_im.getpixel((500,100))[i]-9) for i in range(3))<=1,reset_im.getpixel((500,100)))
# Cancel first: the shared confirmation dialog must be non-destructive and restorable.
click(wx,wy,620,743)
time.sleep(.55)
check('reset dialog cancel preserves overrides',config().get('shortcut_bindings',{})!={},config().get('shortcut_bindings',{}))
click(wx,wy,438,139)
time.sleep(1.0)
reset_dialog=shot(wid,'shortcuts-reset-dialog-reopened.png')
# Confirm is the destructive action at the lower right of the centered dialog.
click(wx,wy,782,743)
time.sleep(.8)
after_reset=shot(wid,'shortcuts-after-reset.png')
check('reset all confirmation clears overrides',config().get('shortcut_bindings',{})=={},config().get('shortcut_bindings',{}))
reset_table=vs.detect_table(Image.open(after_reset).convert('RGB'))
check('reset all restores full default row rhythm',reset_table['first_sep']==313 and reset_table['second_sep']==367,reset_table)

# Runtime rebinding: after replacing the first Open Command Center binding before reset, repeat that rebind and verify Ctrl+K no longer opens while Ctrl+Shift+X does.
click(wx,wy,1040,139); time.sleep(.15)
key('ctrl+a'); time.sleep(.05); key('BackSpace')
time.sleep(.55)
click(wx,wy,725,251)
time.sleep(.25)
key('ctrl+shift+x')
time.sleep(.75)
check('second recording reapplies command-center replacement',config().get('shortcut_bindings',{}).get('openCommandCenter')==expected,config().get('shortcut_bindings',{}).get('openCommandCenter'))
key('Escape')
time.sleep(.9)
main_before=shot(wid,'main-before-runtime-shortcut.png')
closed_rows=filtered_table(main_before)
check('Escape after capture closes settings and releases stale focus',len(closed_rows)==0,closed_rows)
key('ctrl+k')
time.sleep(.55)
after_old=shot(wid,'main-after-old-shortcut.png')
old_diff=diff(crop(main_before,(300,100,1000,900)),crop(after_old,(300,100,1000,900)))
check('removed Ctrl+K binding no longer opens command center',old_diff<100,old_diff)
key('ctrl+shift+x')
time.sleep(.75)
after_new=shot(wid,'main-after-new-shortcut.png')
new_diff=diff(crop(main_before,(300,100,1000,900)),crop(after_new,(300,100,1000,900)))
check('new Ctrl+Shift+X binding opens command center',new_diff>1000,new_diff)

result={'passed':sum(1 for c in checks if c['ok']),'total':len(checks),'checks':checks,'old_diff':old_diff,'new_diff':new_diff}
(OUT/'result.json').write_text(json.dumps(result,indent=2))
print(json.dumps({'passed':result['passed'],'total':result['total'],'old_diff':old_diff,'new_diff':new_diff},indent=2))
if result['passed']!=result['total']: sys.exit(1)
