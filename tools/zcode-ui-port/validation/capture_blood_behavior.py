import subprocess,time,re,sys
subprocess.run(['python3','/home/ubuntu/repos/astracode-blood/tools/zcode-ui-port/validation/probe_blood_behavior_fixture.py'],stdout=subprocess.DEVNULL)
time.sleep(2.0)
subprocess.run(['xdotool','search','--name','Astracode','windowactivate','--sync'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
time.sleep(.2)
subprocess.run(['xdotool','key','ctrl+comma'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
time.sleep(.8)
out=subprocess.run(['xdotool','search','--name','Astracode','getwindowgeometry','--shell'],text=True,capture_output=True).stdout
vals=dict(re.findall(r'(X|Y|WIDTH|HEIGHT)=(\d+)',out))
if not vals:
 print('no window',out); sys.exit(1)
x=int(vals['X']); y=int(vals['Y'])
# Behavior nav row, current Astracode nav row center y=411.
subprocess.run(['xdotool','mousemove',str(x+64),str(y+411),'mousedown','1'],stdout=subprocess.DEVNULL)
time.sleep(.06); subprocess.run(['xdotool','mouseup','1'],stdout=subprocess.DEVNULL)
time.sleep(1.2)
wid=subprocess.run(['xdotool','search','--name','Astracode'],text=True,capture_output=True).stdout.strip().splitlines()[-1]
subprocess.run(['import','-window',wid,'/tmp/behavior-blood.png'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
print('captured',x,y)
