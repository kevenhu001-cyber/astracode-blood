import subprocess,time,re,sys
subprocess.run(['python3','/home/ubuntu/repos/astracode-blood/tools/zcode-ui-port/validation/probe_blood_appearance_fixture.py'],stdout=subprocess.DEVNULL)
time.sleep(2.0)
subprocess.run(['xdotool','search','--name','Astracode','windowactivate','--sync'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
time.sleep(.2)
win=subprocess.run(['xdotool','search','--name','Astracode'],text=True,capture_output=True).stdout.strip().splitlines()[-1]
subprocess.run(['xdotool','windowsize',win,'1280','1400'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
time.sleep(.5)
out=subprocess.run(['xdotool','search','--name','Astracode','getwindowgeometry','--shell'],text=True,capture_output=True).stdout
vals=dict(re.findall(r'(X|Y|WIDTH|HEIGHT)=(\d+)',out))
if not vals:
 print('no window',out); sys.exit(1)
x=int(vals['X']); y=int(vals['Y'])
subprocess.run(['xdotool','key','ctrl+comma'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
time.sleep(.8)
# ZCode settings navigation Appearance row center at x=129,y=234 in a 1280px-wide reference viewport.
subprocess.run(['xdotool','mousemove',str(x+129),str(y+234),'mousedown','1'],stdout=subprocess.DEVNULL)
time.sleep(.06); subprocess.run(['xdotool','mouseup','1'],stdout=subprocess.DEVNULL)
time.sleep(1.4)
wid=subprocess.run(['xdotool','search','--name','Astracode'],text=True,capture_output=True).stdout.strip().splitlines()[-1]
subprocess.run(['import','-window',wid,'/tmp/appearance-blood-full.png'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
print('captured',x,y,wid)
