"""Build the credential-free Windows Connect preview using only Windows inbox tools."""
from pathlib import Path
from zipfile import ZipFile,ZipInfo,ZIP_DEFLATED
from hashlib import sha256

root=Path(__file__).resolve().parents[1]
dest=root/'public'/'NCSW-Connect.zip'
files={
'Install NCSW Connect.cmd':r'''@echo off
setlocal
echo NCSW Connect - simulation preview
echo Installs a launcher under your user profile and a desktop shortcut.
echo No administrator access, service, remote desktop or automatic startup.
echo Connection checks run locally. The browser handles session pairing.
choice /C YN /M "Install for this Windows user"
if errorlevel 2 exit /b 0
set "target=%LOCALAPPDATA%\NCSW\Connect"
if not exist "%target%" mkdir "%target%"
if not exist "%target%" goto failed
copy /y "%~dp0NCSW Connect.cmd" "%target%\NCSW Connect.cmd" >nul || goto failed
copy /y "%~dp0Remove NCSW Connect.cmd" "%target%\Remove NCSW Connect.cmd" >nul || goto failed
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -NonInteractive -Command "$ErrorActionPreference='Stop'; $ws=New-Object -ComObject WScript.Shell; $s=$ws.CreateShortcut((Join-Path ([Environment]::GetFolderPath('DesktopDirectory')) 'NCSW Connect.lnk')); $s.TargetPath=Join-Path $env:target 'NCSW Connect.cmd'; $s.WorkingDirectory=$env:target; $s.Save()"
if errorlevel 1 goto failed
echo Installed. Run Remove NCSW Connect from the extracted folder to uninstall.
call "%target%\NCSW Connect.cmd"
exit /b
:failed
echo Setup incomplete. Extract the entire ZIP first or open the browser link in README.txt.
pause
exit /b 1
''',
'NCSW Connect.cmd':r'''@echo off
setlocal
title NCSW Connect - local diagnostics
echo NCSW Connect / simulation only
echo These checks stay on this PC. No device settings will be changed.
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -NonInteractive -Command "$ErrorActionPreference='Stop'; try { $p=@(Get-Process -Name 'ATF_DSP_PC-TOOL_6' -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne 0 -and $_.Path -like ($env:ProgramFiles+'\Audiotec Fischer\*\ATF_DSP_PC-TOOL_6.exe') }); if($p.Count -eq 1){ Write-Host 'PC-Tool 6 running'; Add-Type -AssemblyName UIAutomationClient; $w=[Windows.Automation.AutomationElement]::FromHandle($p[0].MainWindowHandle); $nodes=$w.FindAll([Windows.Automation.TreeScope]::Descendants,[Windows.Automation.Condition]::TrueCondition); foreach($id in 'lbl_stat_dev','lblWinfo_val','lbl_stat_vers'){ $values=@($nodes | Where-Object { $_.Current.AutomationId -match ('(^|[.])'+$id+'$') } | ForEach-Object { $_.Current.Name } | Sort-Object -Unique); if($values.Count -eq 1){ Write-Host $id $values[0] } } } else { Write-Host 'Open one visible HELIX PC-Tool 6 window to check its labels.' } } catch { Write-Host 'PC-Tool labels unavailable.' }; try { $dev=@(Get-PnpDevice -PresentOnly | Where-Object { $_.InstanceId -like 'USB\*' -and $_.FriendlyName -match 'HELIX|BRAX|Audiotec Fischer|MATCH DSP' }); Write-Host 'Possible USB processor matches:' $dev.Count; $dev | ForEach-Object {Write-Host $_.FriendlyName $_.Status} } catch {Write-Host 'USB inventory unavailable.'}; try { $r=Invoke-WebRequest -UseBasicParsing -Uri 'https://ncsw-helix-relay.vercel.app/tuning' -TimeoutSec 8; if($r.Content -match 'NCSW / Tuning studio'){ Write-Host 'Tuning page reachable' }else{ Write-Host 'Unexpected page. Check the network.' } } catch { Write-Host 'Page check failed. Check your internet connection.' }"
echo PC-Tool may display a demo model. USB identity is unverified.
echo Open your private Garage link instead for a vehicle-linked session.
choice /C YN /M "Open guest tuning in your browser"
if errorlevel 2 exit /b 0
start "" "https://ncsw-helix-relay.vercel.app/tuning"
''',
'Remove NCSW Connect.cmd':r'''@echo off
setlocal
choice /C YN /M "Remove the NCSW Connect launcher and shortcut"
if errorlevel 2 exit /b 0
set "target=%LOCALAPPDATA%\NCSW\Connect"
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -NonInteractive -Command "$ErrorActionPreference='Stop'; $link=Join-Path ([Environment]::GetFolderPath('DesktopDirectory')) 'NCSW Connect.lnk'; if(Test-Path -LiteralPath $link){$ws=New-Object -ComObject WScript.Shell; if($ws.CreateShortcut($link).TargetPath -eq (Join-Path $env:target 'NCSW Connect.cmd')){Remove-Item -LiteralPath $link}}"
if exist "%target%\NCSW Connect.cmd" del "%target%\NCSW Connect.cmd"
(
if exist "%target%\Remove NCSW Connect.cmd" del "%target%\Remove NCSW Connect.cmd"
rmdir "%target%" 2>nul
exit /b
)
''',
'README.txt':'''NCSW Connect | Windows preview
Extract all files. Review the unsigned scripts before use. If local policy blocks
them, leave those safeguards on. The web session works without installation.
Open Install NCSW Connect.cmd to add the shortcut or run NCSW Connect.cmd once.
Use Remove NCSW Connect.cmd to uninstall. No driver or PC-Tool is installed.
PC-Tool and USB checks are local hints. A demo may display a device name.
For vehicle-linked sessions use your existing customer Garage and choose Remote tuning.
For guest sessions open https://ncsw-helix-relay.vercel.app/tuning
Enter the private invitation, consent and compare the six digits with the operator.
Keep the page active. Sharing a microphone is optional and transmits only band levels.
End the session before closing. Saved spectra and projects stay in your downloads.
This preview cannot tune a physical processor.
'''}
if __name__=='__main__':
    with ZipFile(dest,'w') as archive:
        for name,data in files.items():
            archive.writestr(ZipInfo(name,(2026,1,1,0,0,0)),data.replace('\n','\r\n').encode('ascii'),compress_type=ZIP_DEFLATED)
    with ZipFile(dest) as archive:
        assert not archive.testzip() and set(archive.namelist())==set(files)
        for name in archive.namelist():
            data=archive.read(name)
            assert data==files[name].replace('\n','\r\n').encode('ascii')
            assert max(map(len,data.splitlines()))<8000
    print(sha256(dest.read_bytes()).hexdigest())
