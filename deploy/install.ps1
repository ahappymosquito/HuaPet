# Verify GitHub assets and install a per-user HuaPet relay on Windows x64.
& {
 $ErrorActionPreference = 'Stop'
 $version='@VERSION@'
 $digest='@SHA256@'
 $name="HuaPet-Relay-win32-x64-$version.zip"
 if (![Environment]::Is64BitOperatingSystem) { throw 'Windows x64 required.' }
 $root=Join-Path $env:LOCALAPPDATA 'HuaPetRelay'
 $shortcut=Join-Path ([Environment]::GetFolderPath('Startup')) 'HuaPet Relay.lnk'
 if ($env:HUAPET_EXTRACT) { $dest=$env:HUAPET_EXTRACT }
 else {
   if ((Test-Path -LiteralPath $root) -or (Test-Path -LiteralPath $shortcut)) { throw 'Existing installation detected. Use the upgrade guide.' }
   $dest=Join-Path $root $version
 }
 if (Test-Path -LiteralPath $dest) { throw 'Target already exists.' }
 $archive=Join-Path ([IO.Path]::GetTempPath()) ("HuaPet-"+[Guid]::NewGuid().ToString("N")+".zip")
 try {
   if ($env:HUAPET_ARCHIVE) { Copy-Item -LiteralPath $env:HUAPET_ARCHIVE -Destination $archive }
   else {
     [Net.ServicePointManager]::SecurityProtocol=[Net.SecurityProtocolType]::Tls12
     Invoke-WebRequest -UseBasicParsing -Uri "https://github.com/ahappymosquito/HuaPet/releases/download/v$version/$name" -OutFile $archive
   }
   if ((Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash -ne $digest) { throw 'SHA256 mismatch' }
   Add-Type -AssemblyName System.IO.Compression.FileSystem
   [IO.Compression.ZipFile]::ExtractToDirectory($archive,$dest)
 } finally {
   if (Test-Path -LiteralPath $archive) { Remove-Item -LiteralPath $archive }
 }
 $node=Join-Path $dest 'node.exe'
 & $node -v
 if ($LASTEXITCODE) { throw 'Runtime unavailable.' }
 if ($env:HUAPET_EXTRACT) { return }
 $data=Join-Path $root 'data'
 New-Item -ItemType Directory -Path $data | Out-Null
 $shell=Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
 $params='-NoProfile -WindowStyle Hidden -Command "$env:HUAPET_DATA=(Join-Path $env:LOCALAPPDATA ''HuaPetRelay\data''); $env:PORT=17861; & ''.\@VERSION@\node.exe'' ''.\@VERSION@\dist\relay\start.cjs''"'
 $proc=Start-Process -FilePath $shell -WorkingDirectory $root -ArgumentList $params -WindowStyle Hidden -PassThru
 for($i=0;$i -lt 25;$i++){
   Start-Sleep -Milliseconds 400
   if($proc.HasExited){throw 'Relay stopped. Check port 17861.'}
   try { if((Invoke-RestMethod 'http://127.0.0.1:17861/readyz' -TimeoutSec 2).ok){break} } catch {}
 }
 if ($i -eq 25 -or $proc.HasExited) { throw 'Relay readiness check failed.' }
 $link=(New-Object -ComObject WScript.Shell).CreateShortcut($shortcut)
 $link.TargetPath=$shell
 $link.Arguments=$params
 $link.WorkingDirectory=$root
 $link.Save()
 Write-Output 'Local console: http://127.0.0.1:17861/'
 $old=$env:HUAPET_DATA
 try {
   $env:HUAPET_DATA=$data
   & $node (Join-Path $dest 'dist\relay\setup.cjs')
 } finally { $env:HUAPET_DATA=$old }
}
