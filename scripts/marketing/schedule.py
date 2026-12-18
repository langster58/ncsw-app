"""Install the per-user worker on the current Mac. Never embeds account credentials."""
import os,subprocess,shutil,plistlib
from pathlib import Path
base=Path(__file__).resolve().parent
label='com.ncsw.workshop.analytics'
support=Path.home()/'Library/Application Support/NCSW Analytics'
support.mkdir(exist_ok=True,mode=0o700)
if not (support/'vault').exists():
 subprocess.run(['swiftc',str(base/'Vault.swift'),'-o',str(support/'vault')],check=True)
file=Path.home()/'Library/LaunchAgents'/(label+'.plist')
node=shutil.which('node')
assert node
opts=dict(Label=label,ProgramArguments=[node,str(base/'import.mjs')],StartCalendarInterval=dict(Hour=6,Minute=15),StandardOutPath=str(support/'run.log'),StandardErrorPath=str(support/'errors.log'),ProcessType='Background',Umask=63)
if file.exists():
 assert plistlib.loads(file.read_bytes())==opts, 'Inspect existing job before replacing it'
else:file.write_bytes(plistlib.dumps(opts))
domain='gui/'+str(os.getuid())
if subprocess.run(['launchctl','print',domain+'/'+label],capture_output=True).returncode:
 subprocess.run(['launchctl','bootstrap',domain,str(file)],check=True)
subprocess.run(['launchctl','kickstart',domain+'/'+label],check=True)
