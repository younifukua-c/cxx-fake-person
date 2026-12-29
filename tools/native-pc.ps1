# Isolated Win64 checks. No editor window, installer, network service or live profile.
param(
    [ValidateSet('Roots','Sdk','Rules','Map','Contract','Furniture','Crockery','PlaceSetting','Cleaning','ServiceAisle','N01Parts','N01Stock','N01YardParts','N01Build','N01Check','Survey','Build','Package','Verify')][string]$Action='Sdk',
    [string]$Engine='E:/Epic Games/UE_5.9/Engine',
    [string]$Llvm='D:/dev/llvm/bin',
    [string]$Package='',
    [string]$Revision='',
    [string]$Trial='',
    [switch]$RequireCoop,
    [switch]$RequireSoilFilm
)
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path "$PSScriptRoot/..").Path
if ((Test-Path -LiteralPath "$root/.work/office.lock") -or
    (Test-Path -LiteralPath "$root/.work/remote-pending.json")) {
    throw 'Local native jobs disabled during office hours or while a remote result is unresolved.'
}
$project = "$root/Unreal/Pineveil.uproject"
. "$PSScriptRoot/native-receipt.ps1"
if ($Trial -or $Revision) {
    if ($Trial -cnotmatch '^[0-9a-f]{32}\z') { throw 'Use a fresh 32-hex N01 trial ID and full revision' }
    Assert-PineveilRevision $root $Revision
    $proof = "E:/temp/Pineveil/NativePC/N01-$Trial"
    if ($Action -eq 'N01Build') {
        $dusk = Get-PineveilMapDigest $root Dusk
        $asset = "${Revision}:Unreal/Content/Pineveil/Daily/Dusk.umap"
        if ([long](git -C $root cat-file -s $asset) -gt 1024 -or $LASTEXITCODE) { throw 'Expected Dusk LFS pointer' }
        $pointer = git -C $root show $asset
        if ($LASTEXITCODE -or $pointer -notcontains "oid sha256:$dusk") { throw 'Different Dusk map' }
        New-Item -ItemType Directory -Path $proof -ErrorAction Stop | Out-Null
    } elseif ($Action -in 'N01Check','Build','Package','Verify') {
        $phase = if ($Action -eq 'N01Check') { 'built' } else { 'checked' }
        $map = Get-Content -LiteralPath "$proof/$phase.json" -Raw | ConvertFrom-Json -AsHashtable
        Assert-PineveilMap $root $Revision $Trial $map
        if ($phase -eq 'checked' -and !$map.mapCheck) { throw 'Missing map check' }
    }
}
if ($RequireSoilFilm) {
    if ($Action -notin @('N01Build','N01Check')) { throw 'RequireSoilFilm is only for N01Build or N01Check' }
    if (!(Test-Path -LiteralPath "$root/Unreal/Content/Pineveil/Outdoors/M_Litter.uasset")) {
        throw 'Outdoor rain finish is missing. Existing map unchanged.'
    }
}
if ($RequireCoop) {
    if ($Action -notin @('N01Build','N01Check')) { throw 'RequireCoop is for N01Build or N01Check only' }
    $yard = Get-Content "$root/Unreal/Content/Python/n01_yard.json" -Raw | ConvertFrom-Json
    if (!$yard.prefab) { throw 'No approved poultry assembly registered. Existing map unchanged.' }
}
$ddc = 'E:/temp/Pineveil/ManorLight/Unreal/DDC'
$run = 'E:/temp/Pineveil/NativePC/' + $Action + '-' + [guid]::NewGuid().ToString('N')
Write-Output $run
foreach ($name in @('Logs','Temp','User','Shaders','Profile')) {
    New-Item -ItemType Directory -Path "$run/$name" | Out-Null
}
$env:TEMP = $env:TMP = $env:TMPDIR = "$run/Temp"
$env:DOTNET_CLI_HOME = "$run/Profile"
$env:DOTNET_CLI_TELEMETRY_OPTOUT = '1'
$env:UE_SKIP_UBT_SDK_SETUP = '1'
$env:uebp_LogFolder = "$run/Logs"
$env:PYTHONDONTWRITEBYTECODE = '1'
$env:PYTHONPYCACHEPREFIX = "$run/Temp/Python"
[Environment]::SetEnvironmentVariable('UE-LocalDataCachePath', $ddc, 'Process')
$dotnet = "$Engine/Binaries/ThirdParty/DotNet/10.0/win-x64/dotnet.exe"
$ubt = "$Engine/Binaries/DotNET/UnrealBuildTool/UnrealBuildTool.dll"
function Assert-Win64Sdk {
    $report = & $dotnet $ubt -Mode=ValidatePlatforms -Platforms=Win64 -OutputSDKs "-Log=$run/Logs/sdk.log" 2>&1
    $report | Write-Output
    if ($LASTEXITCODE -ne 0 -or !($report -match 'PlatformValidate: Win64 VALID\b')) {
        throw "UnrealBuildTool cannot build Win64. Check $run/Logs/sdk.log"
    }
}
# UE 5.9 CookCommandlet reads one long package name per line. Let UE
# collect transitive dependencies, including the map's referenced skeletons.
function Write-CookRoots {
    $standard = Get-Content "$root/Unreal/Content/Python/daily_standard.json" -Raw | ConvertFrom-Json
    $source = Get-Content "$root/Unreal/Source/Pineveil/ManorDecor.cpp","$root/Unreal/Source/Pineveil/ManorStage.cpp","$root/Unreal/Source/Pineveil/ManorSurvey.cpp","$root/Unreal/Source/Pineveil/ManorCrockery.cpp","$root/Unreal/Source/Pineveil/ManorCleaning.cpp","$root/Unreal/Source/Pineveil/ManorRunCheck.cpp" -Raw
    $code = $source -join "`n"
    $list = @(
        foreach ($finish in $standard.finishes.PSObject.Properties) {
            $key = $finish.Value.surface + '_' + $finish.Name
            if (!$code.Contains('"' + $key + '"')) { throw "Missing native binding $key" }
            "/Game/Pineveil/Daily/Masters8K/M_$key"
        }
        foreach ($match in [regex]::Matches($code, '"(/(?:Game|Engine)/[a-zA-Z0-9_/]+)\.[a-zA-Z0-9_]+"')) {
            $match.Groups[1].Value
        }
    ) | Sort-Object -Unique
    foreach ($name in $list) {
        $file = $name.Replace('/Game/',"$root/Unreal/Content/").Replace('/Engine/',"$Engine/Content/") + '.uasset'
        if (!(Test-Path -LiteralPath $file -PathType Leaf)) { throw "Missing Cook root $name" }
    }
    if ($list.Count -lt 25) { throw 'Unexpected dynamic asset count' }
    $list | Set-Content -LiteralPath "$run/packages.txt" -Encoding ascii
    foreach ($level in @($standard.approved.map, '/Game/Pineveil/Daily/N01')) {
        $path = $level.Replace('/Game/',"$root/Unreal/Content/")+'.umap'
        if (!(Test-Path -LiteralPath $path -PathType Leaf)) { throw "Missing Cook map $level" }
    }
    Write-Output "Validated $($list.Count) explicit packages, Dusk and N01 maps"
}
if ($Action -eq 'Roots') { Write-CookRoots; return }
if ($Action -eq 'Sdk') { Assert-Win64Sdk; return }
if ($Action -eq 'N01YardParts') {
    # Keep the unapproved source geometry outside Content and the furniture importer.
    & node "$root/tools/n01-furniture.mjs" "$run/yard-parts.json" --yard-parts
    if ($LASTEXITCODE -or !(Test-Path -LiteralPath "$run/yard-parts.json")) { throw 'Incomplete yard source export' }
    Get-FileHash -LiteralPath "$run/yard-parts.json" -Algorithm SHA256
    return
}

$isolated = @('-NoP4','-NoSplash','-NoSound','-NoLiveCoding','-NoAutoSave','-NoZenAutoLaunch',
    '-NoPythonPipInstall','-ddc=(Local)',"-LocalDataCachePath=$ddc","-UserDir=$run/User/",
    "-ShaderWorkingDir=$run/Shaders/","-abslog=$run/Logs/game.log",'-corelimit=2','-unattended',
    '-AsyncStaticMeshCompilationMaxConcurrency=1',
    '-AsyncSkinnedAssetCompilationMaxConcurrency=1','-AsyncTextureCompilationMaxConcurrency=1')
function Invoke-GameCheck($exe, $gameArgs, $minMB, $limit) {
    if (!(Test-Path $ddc)) { throw 'Missing isolated E drive DDC' }
    $clock = [Diagnostics.Stopwatch]::StartNew()
    $available = 0
    do {
        $busy = Get-Process -Name UnrealEditor,UnrealEditor-Cmd -ErrorAction SilentlyContinue
        # Windows can have spare RAM but no headroom left for any new committed pages.
        $memory = Get-CimInstance -ClassName Win32_PerfFormattedData_PerfOS_Memory -Property AvailableMBytes,CommittedBytes,CommitLimit
        $free = [int64]$memory.AvailableMBytes
        $headroom = [math]::Floor(([double]$memory.CommitLimit - $memory.CommittedBytes) / 1MB)
        if (!$busy -and $free -ge $minMB -and $headroom -ge $minMB) { $available++ } else { $available=0 }
        if ($available -lt 2) { Start-Sleep -Seconds 5 }
    } while ($available -lt 2 -and $clock.Elapsed.TotalSeconds -lt 210)
    if ($available -lt 2) { throw "UE busy or insufficient free memory (RAM $free MiB, commit $headroom MiB, need $minMB MiB each)" }
    $params = ($gameArgs + $isolated | ForEach-Object { '"' + $_ + '"' }) -join ' '
    $game = Start-Process -FilePath $exe -ArgumentList $params -WindowStyle Hidden -PassThru
    if (!$game.WaitForExit($limit * 1000)) {
        $game.Kill()
        throw "Check timed out. See $run/Logs/game.log"
    }
    if ($game.ExitCode -ne 0) { throw "UE exit $($game.ExitCode), see $run/Logs/game.log" }
}
if ($Action -in @('Furniture','Crockery','PlaceSetting','Cleaning','ServiceAisle','N01Parts','N01Stock','N01Build','N01Check','Survey')) {
    if ($Action -eq 'N01Stock') {
        & node "$root/tools/n01-furniture.mjs" "$run/stock.json"
        if ($LASTEXITCODE) { throw 'Furniture source export failed' }
    }
    if ($Action -eq 'Cleaning') {
        & node "$root/tools/cleaning-stock.mjs" "$run/cleaning.json"
        if ($LASTEXITCODE) { throw 'Could not read the original cleaning tools' }
    }
    $script = switch ($Action) {
        'Furniture' { 'fit_bedrooms.py' }
        'Crockery' { 'fit_crockery.py' }
        'PlaceSetting' { 'fit_place_setting.py' }
        'Cleaning' { 'fit_cleaning.py' }
        'ServiceAisle' { 'fit_service_aisle.py' }
        'N01Parts' { 'n01_parts.py' }
        'N01Stock' { 'n01_stock.py' }
        'N01Build' { 'n01_level.py' }
        'N01Check' { 'n01_check.py' }
        'Survey' { 'survey_house.py' }
    }
    $env:PINEVEIL_CHECK_DIR = $run
    $env:PINEVEIL_REQUIRE_SOIL = [int]$RequireSoilFilm.IsPresent
    $options = @($project, '-run=pythonscript', "-script=$root/Unreal/Content/Python/$script",
        '-EnablePlugins=GeometryScripting','-DisablePlugins=MetaHumanCharacter','-NullRHI','-NoShaderCompile')
    if ($Action -eq 'N01Check') {
        $options = @($project, '/Game/Pineveil/Daily/N01?game=/Script/Engine.GameModeBase', '-game',
            '-NullRHI','-NoShaderCompile','-DisablePlugins=MetaHumanCharacter','-ForceEnablePython',"-ExecutePythonScript=$root/Unreal/Content/Python/$script")
    }
    Invoke-GameCheck "$Engine/Binaries/Win64/UnrealEditor-Cmd.exe" $options 4400 420
    if ($Action -in @('N01Build','N01Check')) {
        $report = Get-Content "$run/n01.json" -Raw | ConvertFrom-Json
        if (!$report.ok) { throw $report.error }
        $house = Get-Content "$root/Unreal/Content/Python/homestead_n01.json" -Raw | ConvertFrom-Json
        if ($report.level -cne '/Game/Pineveil/Daily/N01' -or $report.revision -cne $house.revision) {
            throw 'N01 level or floor plan revision mismatch'
        }
        if ($RequireSoilFilm -and (!($report.soilFinishes -gt 0) -or
            $report.soilFinishes -ne $report.expectedSoilFinishes)) { throw 'Missing N01 rain finish coverage' }
        if ($RequireCoop -and $report.coop.station -ne $yard.station) { throw 'No matching station in map report' }
        if ($Trial) {
            Assert-PineveilRevision $root $Revision
            if ($Action -eq 'N01Build') {
                $map = @{ revision=$Revision; trial=$Trial; dusk=$dusk; n01=(Get-PineveilMapDigest $root N01)
                    mapBuild=$run; soil=[int]$report.soilFinishes; requireFilm=[bool]$RequireSoilFilm }
                $phase = 'built'
            } else {
                if (($report.porchCutaway -join ',') -cne 'porchBeam,porchRoof' -or
                    $map.soil -ne $report.soilFinishes -or $map.requireFilm -ne [bool]$RequireSoilFilm) {
                    throw 'Different porch or ground-cover assembly'
                }
                $map.mapCheck = $run
                $phase = 'checked'
            }
            Assert-PineveilMap $root $Revision $Trial $map
            $map | ConvertTo-Json | Out-File -LiteralPath "$proof/$phase.json" -NoClobber
        }
        Write-Output $report
        return
    }
    if ($Action -eq 'Survey') {
        if (!(Test-Path "$run/survey.json")) { throw "Survey incomplete, see $run/Logs/game.log" }
        return
    }
    $report = Get-Content "$run/furniture.json" -Raw | ConvertFrom-Json
    if (!$report.ok) { throw $report.error }
    Write-Output $report
    return
}
if ($Action -eq 'Map' -or $Action -eq 'Contract') {
    if ($Action -eq 'Contract') {
        $src = "$root/Unreal/Source/Pineveil"
        $objects = @()
        foreach ($name in @('ManorFloor','ManorFamily','ManorSession','ManorCheckpoint','SceneContract')) {
            $source = if ($name -eq 'SceneContract') { "$root/Unreal/Tests/$name.cpp" } else { "$src/$name.cpp" }
            $objects += "$run/$name.obj"
            & "$Llvm/clang++.exe" -std=c++20 -Wall -Wextra -Werror -fno-exceptions -fno-rtti -fno-math-errno -O2 -I $src -c $source -o "$run/$name.obj"
            if ($LASTEXITCODE) { throw "$name compile failed" }
        }
        @('LIBRARY ucrtbase.dll','EXPORTS','memcpy','memset','expm1') | Set-Content -Encoding ascii "$run/ucrt.def"
        & "$Llvm/llvm-dlltool.exe" -m i386:x86-64 -d "$run/ucrt.def" -l "$run/ucrt.lib"
        if ($LASTEXITCODE) { throw 'Missing test CRT' }
        & "$Llvm/lld-link.exe" /dll /noentry "/out:$run/Contract.dll" @objects "$run/ucrt.lib"
        if ($LASTEXITCODE) { throw 'Map contract link failed' }
    }
    $env:PINEVEIL_CHECK_DIR = $run
    $check = Get-Content "$root/Unreal/Source/Pineveil/ManorRunCheck.cpp" -Raw
    $env:PINEVEIL_CHECK_RIG = [regex]::Match($check, 'Path=TEXT\("(/Game/[^"]+)"').Groups[1].Value
    if (!$env:PINEVEIL_CHECK_RIG) { throw 'Missing delayed mesh reference' }
    $options = @($project, '/Game/Pineveil/Daily/Dusk?game=/Script/Engine.GameModeBase', '-game',
        '-NullRHI','-NoShaderCompile','-DisablePlugins=MetaHumanCharacter','-ForceEnablePython',"-ExecutePythonScript=$root/Unreal/Content/Python/native_scene_check.py")
    Invoke-GameCheck "$Engine/Binaries/Win64/UnrealEditor-Cmd.exe" $options 4400 420
    $scene = Get-Content "$run/scene.json" -Raw | ConvertFrom-Json
    if (!$scene.ok) { throw $scene.error }
    if ($Action -eq 'Contract') {
        if (!$scene.contract.returned) { throw 'Contract check incomplete' }
        $baseline = $scene.contract.survey.privacy
        $rooms = $scene.contract.survey.dividers
        if ($baseline.views.Count -ne 36 -or $rooms.views.Count -ne 36 -or $scene.contract.survey.walks.Count -ne 3) {
            throw 'Missing original or divided-room checks'
        }
        $visible = @($rooms.views | Where-Object { $_.opened.clear }).Count
        $controls = @($rooms.controls.PSObject.Properties | Where-Object { $_.Value.clear }).Count
        Write-Output "Open sightlines of 36: original $($baseline.clear), closed $($rooms.clear), open $visible. Public and doorway controls: $controls/5. No rendering."
        if ($rooms.clear -or !$visible -or $controls -ne 5) { throw 'Review sightlines in scene.json' }
    }
    $scene | Format-List actors,controller,mesh,render
    return
}

if ($Action -eq 'Rules') {
    $src = "$root/Unreal/Source/Pineveil"
    $modules = @()
    foreach ($name in @('ManorFloor','ManorFamily','ManorSession','ManorCheckpoint','ManorRules')) {
        $source = if ($name -eq 'ManorRules') { "$root/Unreal/Tests/$name.cpp" } else { "$src/$name.cpp" }
        $modules += "$run/$name.bc"
        & "$Llvm/clang++.exe" -std=c++20 -Wall -Wextra -Werror -fno-exceptions -fno-rtti -fno-math-errno -O2 -I $src -emit-llvm -c $source -o "$run/$name.bc"
        if ($LASTEXITCODE) { throw "$name compile failed" }
    }
    & "$Llvm/llvm-link.exe" @modules -o "$run/Rules.bc"
    if ($LASTEXITCODE) { throw 'Rules link failed' }
    & "$Llvm/lli.exe" "$run/Rules.bc"
    if ($LASTEXITCODE -gt 1000 -and $LASTEXITCODE -lt 2000) {
        throw "ManorWashChecks.h check failed at line $($LASTEXITCODE-1000)"
    }
    if ($LASTEXITCODE) { throw "ManorRules.cpp check failed, line or process code $LASTEXITCODE" }
    Write-Output 'PASS C++ movement, door, observation, routines, cup, calendar, save state (no renderer)'
    return
}

# Check both loose files and the index of every staged pak / IoStore container.
# A sealed or unreadable index cannot establish that the package is clean.
function Assert-NativePayload($folder) {
    $forbidden = '(?i)(?:^|[\\/",])(?:node_modules|Electron|webserver|electron\.exe|node\.exe|chrome(?:_elf\.dll|\.exe)|libcef\.dll|app\.asar|three(?:\.module)?(?:\.min)?\.js|play-local\.mjs|index\.html|native_scene_\w+\.py)(?:[\\/",]|$)'
    $files = @(Get-ChildItem -LiteralPath $folder -Recurse -File)
    $bad = $files | Where-Object { $_.FullName -match $forbidden } | Select-Object -First 1
    if ($bad) { throw "Unexpected web or test payload: $($bad.Name)" }
    $plans = @('Pineveil-01-1.png','Pineveil-01-2.png','PV-01-N01-1.png','PV-01-N01-2.png')
    $containers = @($files | Where-Object { $_.Extension -in '.pak','.utoc' })
    if (!$containers.Count) { throw 'No packaged content to verify' }
    $index = 0
    foreach ($archive in $containers) {
        $list = "$run/Logs/content-$index.csv"
        & "$Engine/Binaries/Win64/UnrealPak.exe" $archive.FullName -List "-CSV=$list" -unattended -NoP4 "-abslog=$run/Logs/archive-$index.log" | Out-Null
        if ($LASTEXITCODE -ne 0 -or !(Test-Path -LiteralPath $list) -or !(Get-Item -LiteralPath $list).Length) {
            throw "Cannot inspect $($archive.Name)"
        }
        if (Select-String -LiteralPath $list -Pattern $forbidden,'<FileNamesNotLoaded' -Quiet) {
            throw "Blocked or unlisted content in $($archive.Name)"
        }
        $plans = @($plans | Where-Object {
            $pattern = '[/\\]Plans[/\\]' + [regex]::Escape($_) + '(?=[",\s]|$)'
            !(Select-String -LiteralPath $list -Pattern $pattern -Quiet)
        })
        $index++
    }
    if ($plans.Count) { throw "Missing staged house drawings: $plans" }
}
if ($Action -eq 'Verify') {
    if (!$Package) { throw 'Specify -Package with the archived Win64 folder' }
    $folder = (Resolve-Path -LiteralPath $Package).Path
    if (!$folder.StartsWith('E:\temp\Pineveil\NativePC\', [StringComparison]::OrdinalIgnoreCase)) {
        throw 'Only test isolated NativePC builds'
    }
    $exe = Join-Path $folder 'Pineveil/Binaries/Win64/Pineveil.exe'
    if (!(Test-Path -LiteralPath $exe -PathType Leaf)) { throw 'Missing Development executable' }
    if ($Trial) {
        $entry = Get-Content -LiteralPath "$proof/package.json" -Raw | ConvertFrom-Json -AsHashtable
        Assert-PineveilMap $root $Revision $Trial $entry
        if ($entry.mapCheck -cne $map.mapCheck -or $entry.folder -ne $folder) { throw 'Different archive run' }
        Assert-PineveilPayload $folder $entry
    }
    Assert-NativePayload $folder
    $options = @('-PineveilCheck','-RenderOffscreen','-windowed','-ForceRes','-ResX=7680','-ResY=4320','-NoTextureStreaming',
        "-ScreenshotSaveDirectory=$run/Frames",'-SaveToUserDir')
    Invoke-GameCheck $exe $options 11500 900
    $success = Select-String -LiteralPath "$run/Logs/game.log" -Pattern 'PINEVEIL PASS frames='
    if (!$success) { throw 'Native interaction check failed' }
    $success.Line
    $cold = "$run/Logs/first.log"
    Copy-Item -LiteralPath "$run/Logs/game.log" -Destination $cold
    if (!(Select-String -LiteralPath $cold -Pattern 'PINEVEIL late-rig=/Game/.+ slots=[1-9]')) {
        throw 'No evidence of delayed rig and material load'
    }
    if (!(Select-String -LiteralPath $cold -SimpleMatch 'PINEVEIL sheets=2 decoded' -Quiet)) {
        throw 'The staged client did not decode both plan pages'
    }
    $slot = @(Get-ChildItem -LiteralPath "$run/User" -Recurse -File -Filter Pineveil_QA_01.sav)
    if ($slot.Count -ne 1) { throw 'Save did not land in the isolated profile' }
    Invoke-GameCheck $exe ($options + '-PineveilRestart') 11500 900
    $faults = Select-String -LiteralPath $cold,"$run/Logs/game.log" -Pattern "Pineveil missing surface|PINEVEIL FAIL|(?:Failed to load|Couldn't find file|Can't find file|Missing package|Failed to find|default material|fallback).*Pineveil/|Pineveil/.*(?:default material|fallback|not found|missing package|unknown custom version)"
    if ($faults) { throw "Staged asset error: $($faults[0].Line)" }
    $saved = Select-String -LiteralPath $cold -Pattern 'PINEVEIL saved-state=([a-fA-F0-9]{8})'
    $restored = Select-String -LiteralPath "$run/Logs/game.log" -Pattern 'PINEVEIL restored-state=([a-fA-F0-9]{8})'
    if (!$saved -or !$restored -or $saved.Matches[0].Groups[1].Value -ne $restored.Matches[0].Groups[1].Value -or
        !(Select-String -LiteralPath "$run/Logs/game.log" -Pattern 'PINEVEIL RESTART PASS')) {
        throw 'State did not survive the process restart'
    }
    Select-String -LiteralPath $cold,"$run/Logs/game.log" -Pattern 'PINEVEIL title-ready-ms='
    foreach ($shot in @('title','cup','porch','return','relaunch','restored')) {
        $image = Get-ChildItem -LiteralPath $run -Recurse -Filter "$shot.png" | Select-Object -First 1
        if (!$image) { throw "Missing $shot.png" }
        $header = Get-Content -LiteralPath $image.FullName -AsByteStream -TotalCount 24
        if ([BitConverter]::ToString([byte[]]$header[16..23]) -ne '00-00-1E-00-00-00-10-E0') { throw "Wrong size for $shot" }
    }
    if ($Trial) {
        $entry.duskVerified = $run
        $entry | ConvertTo-Json -Depth 4 | Out-File -LiteralPath "$proof/verified.json" -NoClobber
        Get-FileHash -LiteralPath "$proof/verified.json" -Algorithm SHA256
    }
    return
}
Assert-Win64Sdk
if ($Action -eq 'Build') {
    & $dotnet $ubt Pineveil Win64 Development "-Project=$project" "-Log=$run/Logs/build.log" -MaxParallelActions=2 -NoHotReload
    if ($LASTEXITCODE) { throw 'Native build failed' }
    return
}
if ($Action -eq 'Package') {
    Write-CookRoots
    if ([int](& node -p 'Math.floor(require("os").freemem()/1048576)') -lt 11500) { throw 'Insufficient memory for cooking Dusk' }
    & "$Engine/Build/BatchFiles/RunUAT.bat" BuildCookRun "-project=$project" -platform=Win64 -clientconfig=Development -build -cook -stage -pak -archive -nop4 -unattended -utf8output -NoCompileEditor -map=/Game/Pineveil/Daily/Dusk+/Game/Pineveil/Daily/N01 "-archivedirectory=$run/Archive" "-stagingdirectory=$run/Stage" "-cookoutputdir=$run/Cook" "-additionalcookeroptions=-PackageListFile=$run/packages.txt -unattended -NullRHI -NoZenAutoLaunch -ddc=(Local) -UserDir=$run/User/ -ShaderWorkingDir=$run/Shaders/"
    if ($LASTEXITCODE) { throw 'Win64 packaging failed' }
    if ($Trial) {
        Assert-PineveilRevision $root $Revision
        Assert-PineveilMap $root $Revision $Trial $map
        $map.folder = (Resolve-Path -LiteralPath "$run/Archive/Windows").Path
        $map.payload = Get-PineveilPayload $map.folder
        $map | ConvertTo-Json -Depth 4 | Out-File -LiteralPath "$proof/package.json" -NoClobber
    }
}
