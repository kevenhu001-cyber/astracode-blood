import subprocess,time,os,re,sys
subprocess.run(['python3','/home/ubuntu/repos/astracode-blood/tools/zcode-ui-port/validation/probe_blood_hooks_fixture.py'],stdout=subprocess.DEVNULL)
time.sleep(2.2)
# focus and open settings
subprocess.run(['xdotool','search','--name','Astracode','windowactivate','--sync'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
time.sleep(.2)
subprocess.run(['xdotool','key','ctrl+comma'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
time.sleep(.7)
# click hooks nav based on reference logical x/y inside window (64,461)
out=subprocess.run(['xdotool','search','--name','Astracode','getwindowgeometry','--shell'],text=True,capture_output=True).stdout
vals=dict(re.findall(r'(X|Y|WIDTH|HEIGHT)=(\d+)',out))
if not vals:
 print('no window',out); sys.exit(1)
x=int(vals['X']); y=int(vals['Y'])
subprocess.run(['xdotool','mousemove',str(x+64),str(y+699),'mousedown','1'],stdout=subprocess.DEVNULL)
time.sleep(.06)
subprocess.run(['xdotool','mouseup','1'],stdout=subprocess.DEVNULL)
time.sleep(1.5)
subprocess.run(['import','-window',out and subprocess.run(['xdotool','search','--name','Astracode'],text=True,capture_output=True).stdout.strip().splitlines()[-1],'/tmp/hooks-blood-list.png'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
print('captured',x,y)
