import subprocess,time,re
subprocess.run(['python3','/home/ubuntu/repos/astracode-blood/tools/zcode-ui-port/validation/probe_blood_hooks_fixture.py'],stdout=subprocess.DEVNULL)
time.sleep(2.0)
subprocess.run(['xdotool','search','--name','Astracode','windowactivate','--sync'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
time.sleep(.2)
subprocess.run(['xdotool','key','ctrl+comma'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
time.sleep(.7)
out=subprocess.run(['xdotool','search','--name','Astracode','getwindowgeometry','--shell'],text=True,capture_output=True).stdout
vals=dict(re.findall(r'(X|Y|WIDTH|HEIGHT)=(\d+)',out)); x=int(vals['X']); y=int(vals['Y'])
def click(lx,ly,delay=.35):
 subprocess.run(['xdotool','mousemove',str(x+lx),str(y+ly),'mousedown','1'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
 time.sleep(.06); subprocess.run(['xdotool','mouseup','1'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(delay)
click(64,699,1.5)
click(600,258,1.2)
click(400,455,1.0)
subprocess.run(['xdotool','mousemove',str(x+100),str(y+760)],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
time.sleep(.15)
wid=subprocess.run(['xdotool','search','--name','Astracode'],text=True,capture_output=True).stdout.strip().splitlines()[-1]
subprocess.run(['import','-window',wid,'/tmp/hooks-blood-delete-dialog.png'],check=True)
print('captured',x,y)
