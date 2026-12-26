# The editable level stays in the checkout. Derived data, screenshots, shader
# compilation and staging all go to an isolated folder on the work disk.
param(
  [Parameter(Mandatory=$true)][ValidateSet('BuildMap','Cook','Play','Open','Stage','Check','CheckPackage')][string]$Action,
  [string]$Engine='E:/Epic Games/UE_5.9/Engine',
  [string]$Output='E:/temp/Pineveil/ManorLight/Preview',
  [string]$Cache='E:/temp/Pineveil/ManorLight/Unreal/DDC',
  [string]$Label=(Get-Date -Format 'yyyyMMdd_HHmmss')
)
$ErrorActionPreference='Stop'
if($Label -notmatch '^[a-zA-Z0-9_-]+$'){throw 'Invalid run label'}
$repo=(Resolve-Path "$PSScriptRoot/..").Path.Replace('\','/')
$project="$repo/Unreal/Pineveil.uproject"
$cmd="$Engine/Binaries/Win64/UnrealEditor-Cmd.exe"
if(!(Test-Path $cmd) -or !(Test-Path $project)){throw 'UE 5.9 and Pineveil required'}
foreach($path in @($Engine,$Output,$Cache)){
  if([IO.Path]::GetPathRoot([IO.Path]::GetFullPath($path)) -ne 'E:\'){throw "Use E: for UE work ($path)"}
}
foreach($dir in @('User','Shaders','Temp','Logs','Cooked','Exports','Backups','Staging','Profile')){
  New-Item "$Output/$dir" -ItemType Directory -Force|Out-Null
}
$env:UE_PINEVEIL_OUTPUT="$Output/Exports"
$env:TMP=$env:TEMP=$env:TMPDIR="$Output/Temp"
$env:PYTHONPYCACHEPREFIX="$Output/Temp/Python"
$env:PYTHONDONTWRITEBYTECODE='1'
$env:DOTNET_CLI_HOME="$Output/Profile"
$env:UE_SDKS_ROOT=''
$env:uebp_LogFolder="$Output/Logs"
[Environment]::SetEnvironmentVariable('UE-LocalDataCachePath',$Cache,'Process')
$log="$Output/Logs/$Action-$Label"
$map='/Game/Pineveil/Preview/Walk'
$cooked="$Output/Cooked/Walk/Windows"
$stage="$Output/Staging/Windows"
$stagedProject='../../../Pineveil/Pineveil.uproject'
function Resolve-PineveilGameBinary {
  if(!(Test-Path "$stage/Pineveil/Pineveil.uproject")){throw "No staged .uproject under $stage"}
  foreach($relative in @('Pineveil/Binaries/Win64/Pineveil.exe','Engine/Binaries/Win64/UnrealGame.exe')){
    if(Test-Path "$stage/$relative"){return $relative}
  }
  throw 'Missing staged development executable'
}
if($Action -eq 'BuildMap'){
  $walk="$repo/Unreal/Content/Pineveil/Preview/Walk.umap"
  if(Test-Path $walk){throw 'Existing preview preserved'}
  $source="$repo/Unreal/Content/Pineveil/Manor/Manor.umap"
  $hash=(Get-FileHash -LiteralPath $source).Hash
  $backup="$Output/Backups/Manor-$hash.umap"
  if(!(Test-Path $backup)){Copy-Item -LiteralPath $source -Destination $backup}
  if((Get-FileHash -LiteralPath $backup).Hash -ne $hash){throw 'Map backup failed verification'}
  & node "$PSScriptRoot/estate-father-check.mjs" --table
  if($LASTEXITCODE -ne 0){throw 'Re-export the table action before BuildMap'}
}elseif(!(Test-Path "$repo/Unreal/Content/Pineveil/Preview/Walk.umap")){
  throw 'Run BuildMap first'
}
$display=@('-ini:Engine:[SystemSettings]:r.Nanite=0',
  '-ini:Engine:[SystemSettings]:r.DefaultFeature.AutoExposure=0',
  '-ini:Engine:[SystemSettings]:r.DefaultFeature.AutoExposure.Bias=0.45')
$shared=$display+@('-NoP4','-NoSplash','-NoLiveCoding','-NoAutoSave','-NoLogTimes',
  '-NoZenAutoLaunch','-NoPythonPipInstall','-ddc=(Local)',"-LocalDataCachePath=$Cache",
  '-AsyncStaticMeshCompilationMaxConcurrency=1','-AsyncSkinnedAssetCompilationMaxConcurrency=1',
  '-AsyncTextureCompilationMaxConcurrency=1',
  "-UserDir=$Output/User/","-ShaderWorkingDir=$Output/Shaders/","-abslog=$log.log",
  '-ini:Engine:[DevOptions.Shaders]:NumUnusedShaderCompilingThreads=27',
  '-ini:Engine:[DevOptions.Shaders]:PercentageUnusedShaderCompilingThreads=80')
# UE 5.9 forces virtual cores minus one shader workers when cores <= 4.
$cores=if($Action -eq 'Cook'){2}else{4}
$flags=$shared+@('-unattended','-NoSound',"-corelimit=$cores",'-stdout','-FullStdOutLogOutput')
$play=@('-RenderOffscreen','-windowed','-ResX=1440','-ResY=810','-BENCHMARK','-FPS=30','-BENCHMARKSECONDS=9',
  "-ExecCmds=r.HighResScreenshotDelay 12,HighResShot 1440x810 filename=$Output/Exports/$Action-$Label.png")
switch($Action){
  'BuildMap' {
    $opts=@($project,'-NullRHI','-run=pythonscript',"-script=$repo/Unreal/Content/Python/preview_map.py")+$flags
  }
  'Check' {
    $opts=@($project,'-RenderOffscreen','-AllowCommandletRendering','-NoTextureStreaming',
      '-ini:Engine:[DevOptions.Shaders]:bAllowAsynchronousShaderCompiling=False',
      '-run=pythonscript',"-script=$repo/Unreal/Content/Python/preview_check.py")+$flags
  }
  'Play' {
    $opts=@($project,$map,'-game')+$play+$flags
  }
  'Open' {
    # User launch only. Use the sample map without changing the project's default.
    $cmd="$Engine/Binaries/Win64/UnrealEditor.exe"
    $opts=@($project,$map,'-game','-windowed','-ResX=1440','-ResY=810','-ExecCmds=t.MaxFPS 60')+$shared
  }
  'Cook' {
    # The installed DX12 game uses SM6. Skip the unused DX11/SM5 variants
    # inherited from BaseEngine.ini, without editing project or engine files.
    $win='-ini:Engine:[/Script/WindowsTargetPlatform.WindowsTargetSettings]:'
    $opts=@($project,'-run=Cook','-TargetPlatform=Windows',"-Map=$map","-OutputDir=$cooked",
      "${win}-D3D11TargetedShaderFormats=PCD3D_SM5","${win}-D3D12TargetedShaderFormats=PCD3D_SM5",
      '-SkipZenStore','-SkipCookingEditorContent','-unversioned','-NoGameAlwaysCook','-NullRHI',
      '-legacyiterative','-ini:Engine:[DevOptions.Shaders]:MaxShaderJobBatchSize=8')+$flags
  }
  'Stage' {
    # A Win64 launcher stub and pak manifests are normally constructed inside
    # the checkout. Loose cooked files can instead use the supplied game exe.
    if(Test-Path "$repo/Unreal/Intermediate/UAT/Windows/UECommandLine.txt"){
      throw 'Another staging task has a project command line. Preserving it.'
    }
    if((Test-Path $stage) -and (Get-ChildItem -LiteralPath $stage -Force)){
      throw "Existing stage preserved at $stage"
    }
    if(!(Test-Path "$cooked/Pineveil/Content/Pineveil/Preview/Walk.umap")){
      throw 'The Walk level has not been cooked yet'
    }
    $cmd="$Engine/Binaries/DotNET/AutomationTool/AutomationTool.exe"
    $opts=@('BuildCookRun',"-project=$project",'-noP4','-unattended','-nocompile','-nocompileuat',
      '-skipbuild','-skipbuildclient','-skipcook','-stage','-platform=Win64','-clientconfig=Development',
      '-NoDebugInfo','-NoBootstrapExe','-SkipIoStore',"-CookOutputDir=$cooked","-stagingdirectory=$Output/Staging")
  }
  'CheckPackage' {
    $cmd="$stage/$(Resolve-PineveilGameBinary)"
    $opts=@($stagedProject,$map)+$play+$flags
  }
}
Write-Output "$Action $log"
if((Get-CimInstance Win32_OperatingSystem).FreePhysicalMemory -lt 2621440){
  throw 'Less than 2.5 GiB physical memory available. Retry this stage when memory recovers.'
}
$busy=Get-CimInstance Win32_Process -Filter "Name='UnrealEditor-Cmd.exe' OR Name='UnrealEditor.exe'" |
  Where-Object {$_.CommandLine -and $_.CommandLine.Replace('\','/').Contains($project)}
if($busy){throw "Pineveil in use by UE PID $($busy.ProcessId)"}
if($opts -match '"'){throw 'Invalid quotes in a UE argument'}
$quoted=$opts|ForEach-Object {'"'+$_+'"'}
if($Action -eq 'Open'){
  Start-Process -FilePath $cmd -ArgumentList $quoted -WorkingDirectory "$repo/Unreal"
  return
}
$proc=Start-Process -FilePath $cmd -ArgumentList $quoted -WindowStyle Hidden -PassThru `
  -RedirectStandardOutput "$log.out" -RedirectStandardError "$log.err"
if(!$proc.HasExited){
  $proc.PriorityClass='Idle'
  $proc.ProcessorAffinity=if([Environment]::ProcessorCount -ge 8){0xF0}else{1}
  Write-Output "PID $($proc.Id) $($proc.PriorityClass) $($proc.ProcessorAffinity)"
}
$proc.WaitForExit()
$exit=$proc.ExitCode
Get-Content "$log.out" -Tail 10
if($exit -ne 0){throw "$Action exited $exit, see $log.out"}
if($Action -eq 'BuildMap' -and (Get-FileHash -LiteralPath $source).Hash -ne $hash){
  throw 'Source map changed during the build. Preserve the backup for inspection.'
}
if($Action -eq 'Stage'){
  $relative=(Resolve-PineveilGameBinary).Replace('/','\')
  $launch='@"%~dp0'+$relative+'" "'+$stagedProject+'" '+$map+' -windowed -ResX=1440 -ResY=810 '+($display -join ' ')
  Set-Content -LiteralPath "$stage/Pineveil-Preview.cmd" -Encoding Ascii -Value $launch
}
