# 经已授权 PowerShell 会话部署离线测试包并将验收结果保存到双机测试目录。
[CmdletBinding()]
param(
 [Parameter(Mandatory)][System.Management.Automation.Runspaces.PSSession]$SessionA,
 [Parameter(Mandatory)][System.Management.Automation.Runspaces.PSSession]$SessionB
)
$ErrorActionPreference = 'Stop'
$release = Join-Path (Split-Path -Parent $PSScriptRoot) 'release\资料\双机测试'
$zip = Join-Path $release 'HuaPet-VM-Check.zip'
$hash = (Get-FileHash -Algorithm SHA256 -LiteralPath $zip).Hash
if ($hash -ne ((Get-Content -LiteralPath "$zip.sha256") -split ' ')[0]) { throw 'VM package checksum mismatch' }
$run = 'HuaPet-QA-' + [guid]::NewGuid().ToString('N')
$machines = @($SessionA, $SessionB)
$paths = @()
foreach ($index in 0,1) {
 $machine=$machines[$index]
 $target=Invoke-Command -Session $machine -ArgumentList $run,$index -ScriptBlock {
  param($run,$index)
  $ErrorActionPreference='Stop'
  $address=@('192.168.65.128','192.168.65.129')[$index]
  if (-not (Get-NetIPAddress -IPAddress $address -ErrorAction SilentlyContinue)) {throw 'Wrong guest address'}
  if ($index -eq 0) {
   $principal=[Security.Principal.WindowsPrincipal]::new([Security.Principal.WindowsIdentity]::GetCurrent())
   if (-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {throw 'A requires administrator rights'}
  }
  $path=Join-Path $env:TEMP $run
  (New-Item -ItemType Directory -Path $path).FullName
 }
 $paths += $target
 Copy-Item -LiteralPath $zip -ToSession $machine -Destination (Join-Path $target 'check.zip')
 Invoke-Command -Session $machine -ArgumentList $target,$hash -ScriptBlock {
  param($path,$expected)
  $ErrorActionPreference='Stop'
  $file=Join-Path $path 'check.zip'
  if ((Get-FileHash -Algorithm SHA256 -LiteralPath $file).Hash -ne $expected) {throw 'Transfer checksum mismatch'}
  Expand-Archive -LiteralPath $file -DestinationPath $path
 }
}
$launch={
 param($path,$side)
 $ErrorActionPreference='Stop'
 Set-Location -LiteralPath $path
 $env:NODE_EXTRA_CA_CERTS=Join-Path $path 'test.crt'
 $rule=$null
 try {
  if ($side -eq 'A') {
   $name='HuaPet-VM-'+[guid]::NewGuid().ToString('N')
   $rule=New-NetFirewallRule -Name $name -DisplayName $name -Direction Inbound -Action Allow -Protocol TCP -LocalAddress 192.168.65.128 -LocalPort 18443 -RemoteAddress 192.168.65.129 -Program (Join-Path $path 'node.exe')
  }
  & .\node.exe test.cjs $side
  if ($LASTEXITCODE -ne 0) {throw "Guest $side failed"}
 } finally {
  if ($rule) {Remove-NetFirewallRule -Name $rule.Name}
 }
}
$job=Invoke-Command -Session $SessionA -ArgumentList $paths[0],'A' -ScriptBlock $launch -AsJob
try {
 $limit=(Get-Date).AddSeconds(60)
 while (-not ((Receive-Job -Job $job -Keep) -match '^READY')) {
  if ($job.State -ne 'Running' -or (Get-Date) -gt $limit) {throw 'Guest A did not reach READY'}
  Start-Sleep -Milliseconds 300
 }
 Invoke-Command -Session $SessionB -ArgumentList $paths[1],'B' -ScriptBlock $launch
 if (-not (Wait-Job -Job $job -Timeout 75)) {throw 'A timeout'}
 Receive-Job -Job $job
} finally {
 if ($job.State -eq 'Running') {Stop-Job -Job $job}
 Remove-Job -Job $job
 $results=New-Item -ItemType Directory -Path (Join-Path $release $run)
 foreach ($i in 0,1) {
  $side=@('A','B')[$i]
  Copy-Item -FromSession $machines[$i] -LiteralPath (Join-Path $paths[$i] "$side-result.txt") -Destination $results.FullName -ErrorAction Continue
 }
}
$ids=foreach ($side in 'A','B') {
 $report=Get-Content -Raw -LiteralPath (Join-Path $results.FullName "$side-result.txt")
 if ($report -notmatch "VMWARE $side" -or $report -notmatch "PASS $side" -or $report -notmatch 'WSS connected \| run (\w+)') {throw "Invalid report $side"}
 $Matches[1]
}
if ($ids[0] -ne $ids[1]) {throw 'Different runs'}
Write-Output "Verified paired guests. Reports saved in $($results.FullName)"
