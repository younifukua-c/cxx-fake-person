# Tiny records and inert text only. Never source the launcher or touch a game installation.
$ErrorActionPreference = 'Stop'
. "$PSScriptRoot/../tools/native-receipt.ps1"
$root = (Resolve-Path "$PSScriptRoot/..").Path
$dir = Join-Path $root ('.work/receipt-' + [guid]::NewGuid().ToString('N'))
$fixture = New-Item -ItemType Directory -Path "$dir/files" -Force
$rev = '1'*40
$trial = '2'*32
function Confirm-Rejected([scriptblock]$Probe, [string]$Reason) {
    try { & $Probe } catch {
        if ($_.Exception.Message -notlike "*$Reason*") { throw }
        return
    }
    throw "Unexpected acceptance: $Reason"
}
foreach ($path in 'native-pc.ps1','native-receipt.ps1') {
    $errors = $null
    $tokens = $null
    [void][Management.Automation.Language.Parser]::ParseFile("$root/tools/$path",[ref]$tokens,[ref]$errors)
    if ($errors) { throw $errors[0] }
}
Confirm-Rejected { Assert-PineveilRevision $root 'short' } 'revision'
$sample = Join-Path $fixture.FullName 'sample.txt'
'before' | Out-File -LiteralPath $sample
$record = @{ payload=Get-PineveilPayload $fixture.FullName }
Assert-PineveilPayload $fixture.FullName $record
'change' | Out-File -LiteralPath $sample
Confirm-Rejected { Assert-PineveilPayload $fixture.FullName $record } 'sample.txt'
'extra' | Out-File -LiteralPath "$fixture/extra.txt"
Confirm-Rejected { Assert-PineveilPayload $fixture.FullName $record } 'count'

& {
    function Get-PineveilMapDigest($Root,$Map) { return "$Map-sample" }
    function Get-PineveilPayload($Folder) { return @{ 'Pineveil/Binaries/Win64/Pineveil.exe'='sample' } }
    $record = @{ revision=$rev; trial=$trial; n01='N01-sample'; dusk='Dusk-sample'
                 mapBuild='build'; mapCheck='map'; payload=Get-PineveilPayload 'sample' }
    Assert-PineveilMap 'sample' $rev $trial $record
    $record.n01 = 'stale'
    Confirm-Rejected { Assert-PineveilMap 'sample' $rev $trial $record } 'Different map'
    $record.n01 = 'N01-sample'
    $check = "$dir/verified.json"
    $record | ConvertTo-Json -Depth 4 | Out-File -LiteralPath $check -NoClobber
    $first = (Get-FileHash $check).Hash
    Confirm-Rejected { Assert-PineveilTrial 'sample' $check $first $rev $trial } 'verification'
    $record.duskVerified = 'dusk'
    $record | ConvertTo-Json -Depth 4 | Out-File -LiteralPath $check
    $digest = (Get-FileHash $check).Hash
    Assert-PineveilTrial 'sample' $check $digest $rev $trial
    Confirm-Rejected { Assert-PineveilTrial 'sample' $check $first $rev $trial } 'receipt'
    Confirm-Rejected { Assert-PineveilTrial 'sample' $check $digest ('0'*40) $trial } 'matching'
    Confirm-Rejected { Assert-PineveilTrial 'sample' $check $digest $rev ('0'*32) } 'matching'
}
'Parsed both scripts. Small fixture checks passed for file contents, count, map, receipt, revision and trial.'
