param([switch]$Configure)
$ErrorActionPreference='Stop'
Set-Location -LiteralPath (Join-Path $PSScriptRoot '..\Portfolio')
if ([int](node -p "process.versions.node.split('.')[0]") -lt 20) { throw 'Install Node 24 LTS before continuing.' }
node ..\verify.cjs
if ($LASTEXITCODE) { throw 'Package verification failed. Extract a fresh copy.' }
$engine = docker info --format '{{.OSType}}'
if ($LASTEXITCODE -or $engine -ne 'linux') {throw 'Start Docker Desktop using Linux containers and run again.'}
$name='tt-classic-preview'
$url='http://127.0.0.1:5181'
$image='thesis-tracker-classic:local'
$exists = docker ps -aq --filter "name=^/$name$"
if ($LASTEXITCODE) {throw 'Could not inspect Docker.'}
if ($exists) {throw 'Run Stop.cmd first to close the existing preview, then start again.'}
$folder=Join-Path $env:LOCALAPPDATA 'ThesisTrackerClassic'
$file=Join-Path $folder 'keys.dpapi'
function Read-ClassicKey([string]$Prompt) {
 $value=Read-Host $Prompt -AsSecureString
 if (!$value -or !$value.Length) {return ''}
 return ([System.Net.NetworkCredential]::new('', $value)).Password.Trim()
}
if ($Configure -or !(Test-Path -LiteralPath $file)) {
 Write-Host 'Enter your Clerk TEST keys for the two account forms. Press Enter to skip accounts.' -ForegroundColor Cyan
 $pk=Read-ClassicKey 'Clerk publishable key (pk_test_)'
 $sk=''
 if ($pk) {
   if ($pk -cnotmatch '^pk_test_[A-Za-z0-9_=-]+$') {throw 'Expected a Clerk test publishable key.'}
   $sk=Read-ClassicKey 'Matching Clerk secret key (sk_test_)'
   if ($sk -cnotmatch '^sk_test_[A-Za-z0-9_-]+$') {throw 'Expected a Clerk test secret key.'}
 }
 $av=Read-ClassicKey 'Alpha Vantage API key (Enter skips prices)'
 if ($av -and $av -notmatch '^[a-zA-Z0-9_-]+$') {throw 'Unexpected key format.'}
 $json=@{CLERK_PUBLISHABLE_KEY=$pk;CLERK_SECRET_KEY=$sk;ALPHA_VANTAGE_API_KEY=$av} | ConvertTo-Json -Compress
 New-Item -Path $folder -ItemType Directory -Force | Out-Null
 $json | ConvertTo-SecureString -AsPlainText -Force | ConvertFrom-SecureString | Set-Content -LiteralPath $file -Encoding ASCII
} else {
 $secret=Get-Content -LiteralPath $file | ConvertTo-SecureString
 $json=([System.Net.NetworkCredential]::new('', $secret)).Password
}
docker build --progress=plain -t $image .
if ($LASTEXITCODE) {throw 'Container build or tests failed.'}
docker run -d --rm --name $name -v tt-classic-pg16:/var/lib/postgresql/data -p 127.0.0.1:5181:8080 $image
if ($LASTEXITCODE) {throw 'Could not start preview. Check port 5181.'}
try {
 $verified=$false
 foreach ($attempt in 1..90) {
   docker exec $name test -f /tmp/backup-ready
   if ($LASTEXITCODE -eq 0) {$verified=$true;break}
   if ((docker inspect --format '{{.State.Running}}' $name) -ne 'true') {break}
   Start-Sleep -Seconds 1
 }
 if (!$verified) {throw 'Account database did not pass the restore check.'}
 Add-Type -AssemblyName System.Security
 $backupFolder=Join-Path $folder 'Backups'
 New-Item -Path $backupFolder -ItemType Directory -Force | Out-Null
 $backup=Join-Path $backupFolder ("accounts-"+(Get-Date -Format 'yyyyMMdd-HHmmss-fff')+".dpapi")
 $encoded=docker exec $name base64 -w 0 /tmp/classic.snapshot
 if ($LASTEXITCODE -or !$encoded) {throw 'Could not receive verified snapshot.'}
 $scope=[System.Security.Cryptography.DataProtectionScope]::CurrentUser
 $encrypted=[System.Security.Cryptography.ProtectedData]::Protect([Convert]::FromBase64String($encoded),$null,$scope)
 [IO.File]::WriteAllBytes($backup,$encrypted)
 $checkBytes=[System.Security.Cryptography.ProtectedData]::Unprotect([IO.File]::ReadAllBytes($backup),$null,$scope)
 if ([Convert]::ToBase64String($checkBytes) -cne $encoded) {throw 'Encrypted backup verification failed.'}
 $encoded=$null
 $checkBytes=$null
 docker exec $name rm -f /tmp/classic.snapshot
 if ($LASTEXITCODE) {throw 'Could not clear temporary snapshot.'}
 Write-Host "8 tables restored and checked. Encrypted backup saved to $backup" -ForegroundColor Green
} catch {
 docker stop $name | Out-Null
 throw
}
$json | docker exec -i $name sh -c 'umask 077 && cat > /tmp/classic.new && mv /tmp/classic.new /tmp/classic.config'
if ($LASTEXITCODE) {throw 'Local configuration transfer failed. Run Stop.cmd and try again.'}
$ready=$false
foreach ($attempt in 1..90) {
 try {
  $health=Invoke-RestMethod "$url/api/healthz" -TimeoutSec 2
  if ($health.status -eq 'ok' -and $health.demoAccessEnabled) {$ready=$true;break}
 } catch {}
 Start-Sleep -Seconds 1
}
if (!$ready) {throw 'Preview did not become ready. Check Docker Desktop logs.'}
node qa/smoke.mjs $url
if ($LASTEXITCODE) {throw 'Preview verification failed.'}
Write-Host "Thesis Tracker Classic is running at $url" -ForegroundColor Green
Start-Process $url
