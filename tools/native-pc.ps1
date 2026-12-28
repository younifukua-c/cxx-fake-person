# Isolated Win64 checks. No editor window, installer, network service or live profile.
param(
    [ValidateSet('Sdk','Rules','Map','Contract','Build','Package','Verify')][string]$Action='Sdk',
    [string]$Engine='E:/Epic Games/UE_5.9/Engine',
    [string]$Llvm='D:/dev/llvm/bin',
    [string]$Package=''
)
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path "$PSScriptRoot/..").Path
$project = "$root/Unreal/Pineveil.uproject"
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
if ($Action -eq 'Sdk') { Assert-Win64Sdk; return }

$isolated = @('-NoP4','-NoSplash','-NoSound','-NoLiveCoding','-NoAutoSave','-NoZenAutoLaunch',
    '-NoPythonPipInstall','-ddc=(Local)',"-LocalDataCachePath=$ddc","-UserDir=$run/User/",
    "-ShaderWorkingDir=$run/Shaders/","-abslog=$run/Logs/game.log",'-corelimit=2','-unattended',
    '-DisablePlugins=MetaHumanCharacter','-AsyncStaticMeshCompilationMaxConcurrency=1',
    '-AsyncSkinnedAssetCompilationMaxConcurrency=1','-AsyncTextureCompilationMaxConcurrency=1')
function Invoke-GameCheck($exe, $gameArgs, $minMB, $limit) {
    if (!(Test-Path $ddc)) { throw 'Missing isolated E drive DDC' }
    $clock = [Diagnostics.Stopwatch]::StartNew()
    $available = 0
    do {
        $busy = Get-Process -Name UnrealEditor,UnrealEditor-Cmd -ErrorAction SilentlyContinue
        $free = [int](& node -p 'Math.floor(require("os").freemem()/1048576)')
        if (!$busy -and $free -ge $minMB) { $available++ } else { $available=0 }
        if ($available -lt 2) { Start-Sleep -Seconds 5 }
    } while ($available -lt 2 -and $clock.Elapsed.TotalSeconds -lt 210)
    if ($available -lt 2) { throw "UE busy or insufficient free memory ($free MiB, need $minMB MiB)" }
    $params = ($gameArgs + $isolated | ForEach-Object { '"' + $_ + '"' }) -join ' '
    $game = Start-Process -FilePath $exe -ArgumentList $params -WindowStyle Hidden -PassThru
    if (!$game.WaitForExit($limit * 1000)) {
        $game.Kill()
        throw "Check timed out. See $run/Logs/game.log"
    }
    if ($game.ExitCode -ne 0) { throw "UE exit $($game.ExitCode), see $run/Logs/game.log" }
}
if ($Action -eq 'Map' -or $Action -eq 'Contract') {
    if ($Action -eq 'Contract') {
        $src = "$root/Unreal/Source/Pineveil"
        $objects = @()
        foreach ($name in @('ManorFloor','ManorSession','ManorCheckpoint','SceneContract')) {
            $source = if ($name -eq 'SceneContract') { "$root/Unreal/Tests/$name.cpp" } else { "$src/$name.cpp" }
            $objects += "$run/$name.obj"
            & "$Llvm/clang++.exe" -std=c++20 -Wall -Wextra -Werror -fno-exceptions -fno-rtti -fno-math-errno -O2 -I $src -c $source -o "$run/$name.obj"
            if ($LASTEXITCODE) { throw "$name compile failed" }
        }
        @('LIBRARY ucrtbase.dll','EXPORTS','memcpy','memset') | Set-Content -Encoding ascii "$run/ucrt.def"
        & "$Llvm/llvm-dlltool.exe" -m i386:x86-64 -d "$run/ucrt.def" -l "$run/ucrt.lib"
        if ($LASTEXITCODE) { throw 'Missing test CRT' }
        & "$Llvm/lld-link.exe" /dll /noentry "/out:$run/Contract.dll" @objects "$run/ucrt.lib"
        if ($LASTEXITCODE) { throw 'Map contract link failed' }
    }
    $env:PINEVEIL_CHECK_DIR = $run
    $options = @($project, '/Game/Pineveil/Daily/Dusk?game=/Script/Engine.GameModeBase', '-game',
        '-NullRHI','-NoShaderCompile','-ForceEnablePython',"-ExecutePythonScript=$root/Unreal/Content/Python/native_scene_check.py")
    Invoke-GameCheck "$Engine/Binaries/Win64/UnrealEditor-Cmd.exe" $options 4400 420
    $scene = Get-Content "$run/scene.json" -Raw | ConvertFrom-Json
    if (!$scene.ok) { throw $scene.error }
    if ($Action -eq 'Contract' -and !$scene.contract.returned) { throw 'Contract check incomplete' }
    $scene | Format-List actors,controller,mesh,render
    return
}

if ($Action -eq 'Rules') {
    $src = "$root/Unreal/Source/Pineveil"
    $modules = @()
    foreach ($name in @('ManorFloor','ManorSession','ManorCheckpoint','ManorRules')) {
        $source = if ($name -eq 'ManorRules') { "$root/Unreal/Tests/$name.cpp" } else { "$src/$name.cpp" }
        $modules += "$run/$name.bc"
        & "$Llvm/clang++.exe" -std=c++20 -Wall -Wextra -Werror -fno-exceptions -fno-rtti -fno-math-errno -O2 -I $src -emit-llvm -c $source -o "$run/$name.bc"
        if ($LASTEXITCODE) { throw "$name compile failed" }
    }
    & "$Llvm/llvm-link.exe" @modules -o "$run/Rules.bc"
    if ($LASTEXITCODE) { throw 'Rules link failed' }
    & "$Llvm/lli.exe" "$run/Rules.bc"
    if ($LASTEXITCODE) { throw "ManorRules.cpp check failed, line or process code $LASTEXITCODE" }
    Write-Output 'PASS C++ movement, door, observation, routines, cup, calendar, save state (no renderer)'
    return
}

if ($Action -eq 'Verify') {
    if (!$Package) { throw 'Specify -Package with the archived Win64 folder' }
    $folder = (Resolve-Path -LiteralPath $Package).Path
    if (!$folder.StartsWith('E:\temp\Pineveil\NativePC\', [StringComparison]::OrdinalIgnoreCase)) {
        throw 'Only test isolated NativePC builds'
    }
    $exe = Join-Path $folder 'Pineveil/Binaries/Win64/Pineveil.exe'
    if (!(Test-Path -LiteralPath $exe -PathType Leaf)) { throw 'Missing Development executable' }
    $options = @('-PineveilCheck','-RenderOffscreen','-windowed','-ForceRes','-ResX=7680','-ResY=4320','-NoTextureStreaming',
        "-ScreenshotSaveDirectory=$run/Frames",'-SaveToUserDir')
    Invoke-GameCheck $exe $options 11500 900
    $success = Select-String -LiteralPath "$run/Logs/game.log" -Pattern 'PINEVEIL PASS frames='
    if (!$success) { throw 'Native interaction check failed' }
    $success.Line
    foreach ($shot in @('title','cup','porch','return')) {
        $image = Get-ChildItem -LiteralPath $run -Recurse -Filter "$shot.png" | Select-Object -First 1
        if (!$image) { throw "Missing $shot.png" }
        $header = Get-Content -LiteralPath $image.FullName -AsByteStream -TotalCount 24
        if ([BitConverter]::ToString([byte[]]$header[16..23]) -ne '00-00-1E-00-00-00-10-E0') { throw "Wrong size for $shot" }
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
    if ([int](& node -p 'Math.floor(require("os").freemem()/1048576)') -lt 11500) { throw 'Insufficient memory for cooking Dusk' }
    & "$Engine/Build/BatchFiles/RunUAT.bat" BuildCookRun "-project=$project" -platform=Win64 -clientconfig=Development -build -cook -stage -pak -archive -nop4 -unattended -utf8output -NoCompileEditor -map=/Game/Pineveil/Daily/Dusk "-archivedirectory=$run/Archive" "-stagingdirectory=$run/Stage" "-cookoutputdir=$run/Cook" "-additionalcookeroptions=-unattended -NullRHI -NoZenAutoLaunch -ddc=(Local) -UserDir=$run/User/ -ShaderWorkingDir=$run/Shaders/"
    if ($LASTEXITCODE) { throw 'Win64 packaging failed' }
}
