# Pure provenance checks shared by the existing queue and the isolated player seat.
# This file never launches a client, reserves a worker, or grants permission to run.
function Assert-PineveilRevision([string]$Root,[string]$Revision) {
    if ($Revision -cnotmatch '^[0-9a-f]{40}\z' -or
        (git -C $Root rev-parse HEAD) -cne $Revision -or $LASTEXITCODE) { throw 'Different source revision' }
    $inputs = @('Unreal/Source','Unreal/Tests','Unreal/Config','Unreal/Pineveil.uproject',
        'Unreal/Content/Python','Unreal/Plans/Pineveil-01-1.png','Unreal/Plans/Pineveil-01-2.png',
        'output/pdf/PV-01-N01-1.png','output/pdf/PV-01-N01-2.png',
        'tools/native-pc.ps1','tools/native-queue.mjs','tools/native-receipt.ps1','tools/test-slot.mjs')
    git -C $Root diff --quiet --no-ext-diff --no-textconv $Revision -- @inputs
    if ($LASTEXITCODE) { throw 'Changed native source or build inputs' }
    $extra = git -C $Root ls-files --others --exclude-standard -- @inputs
    if ($LASTEXITCODE -or $extra) { throw 'Unexpected untracked native inputs' }
}

function Get-PineveilMapDigest([string]$Root,[string]$Map) {
    $file = Join-Path $Root "Unreal/Content/Pineveil/Daily/$Map.umap"
    if ((Get-Item -LiteralPath $file -ErrorAction Stop).Length -lt 1024) { throw "Unresolved $Map map" }
    return (Get-FileHash -LiteralPath $file -Algorithm SHA256 -ErrorAction Stop).Hash
}

function Assert-PineveilMap([string]$Root,[string]$Revision,[string]$Trial,$Record) {
    if ($Record.revision -cne $Revision -or $Record.trial -cne $Trial -or
        $Record.dusk -cne (Get-PineveilMapDigest $Root Dusk) -or
        $Record.n01 -cne (Get-PineveilMapDigest $Root N01)) { throw 'Different map, revision or trial' }
}

function Get-PineveilPayload([string]$Folder) {
    $base = (Get-Item -LiteralPath $Folder -ErrorAction Stop).FullName
    $result = [ordered]@{}
    foreach ($file in Get-ChildItem -LiteralPath $base -Recurse -Force -File -ErrorAction Stop) {
        $key = [IO.Path]::GetRelativePath($base,$file.FullName).Replace('\','/')
        $result.Add($key,(Get-FileHash -LiteralPath $file.FullName -Algorithm SHA256 -ErrorAction Stop).Hash)
    }
    if (!$result.Count) { throw 'Empty archive' }
    return $result
}

function Assert-PineveilPayload([string]$Folder,$Record) {
    $actual = Get-PineveilPayload $Folder
    if ($Record.payload.Count -ne $actual.Count) { throw 'Different package file count' }
    foreach ($name in $actual.Keys) {
        if ($Record.payload[$name] -cne $actual[$name]) { throw "Different package file: $name" }
    }
}

function Assert-PineveilTrial([string]$Folder,[string]$Receipt,[string]$Digest,[string]$Revision,[string]$Trial) {
    if ($Digest -notmatch '^[0-9a-f]{64}\z' -or
        (Get-FileHash -LiteralPath $Receipt -Algorithm SHA256 -ErrorAction Stop).Hash -ne $Digest) {
        throw 'Wrong verification receipt'
    }
    $entry = Get-Content -LiteralPath $Receipt -Raw -ErrorAction Stop | ConvertFrom-Json -AsHashtable
    if ($Revision -cnotmatch '^[0-9a-f]{40}\z' -or $Trial -cnotmatch '^[0-9a-f]{32}\z' -or
        $entry.revision -cne $Revision -or $entry.trial -cne $Trial -or !$entry.duskVerified -or
        !$entry.mapCheck -or !$entry.mapBuild -or !$entry.payload.Contains('Pineveil/Binaries/Win64/Pineveil.exe')) {
        throw 'No matching N01 build and Dusk verification'
    }
    Assert-PineveilPayload $Folder $entry
}
