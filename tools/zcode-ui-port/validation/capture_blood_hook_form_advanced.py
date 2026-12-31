import subprocess,time,os,re,sys
# assumes current hooks window fresh; relaunch for deterministic state
subprocess.run(['python3','/home/ubuntu/repos/astracode-blood/tools/zcode-ui-port/validation/probe_blood_hooks_fixture.py'],stdout=subprocess.DEVNULL)
time.sleep(2.0)
subprocess.run(['xdotool','search','--name','Astracode','windowactivate','--sync'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
time.sleep(.2)
subprocess.run(['xdotool','key','ctrl+comma'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
time.sleep(.7)
out=subprocess.run(['xdotool','search','--name','Astracode','getwindowgeometry','--shell'],text=True,capture_output=True).stdout
vals=dict(re.findall(r'(X|Y|WIDTH|HEIGHT)=(\d+)',out)); x=int(vals['X']); y=int(vals['Y'])
def click(lx,ly):
 subprocess.run(['xdotool','mousemove',str(x+lx),str(y+ly),'mousedown','1'],stdout=subprocess.DEVNULL)
 time.sleep(.06); subprocess.run(['xdotool','mouseup','1'],stdout=subprocess.DEVNULL); time.sleep(.35)
click(64,699)
time.sleep(1.5)
click(1150,195)
time.sleep(1.2)
click(420,471)
time.sleep(.7)
wid=subprocess.run(['xdotool','search','--name','Astracode'],text=True,capture_output=True).stdout.strip().splitlines()[-1]
subprocess.run(['import','-window',wid,'/tmp/hooks-blood-form-advanced.png'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
print('captured',x,y)
