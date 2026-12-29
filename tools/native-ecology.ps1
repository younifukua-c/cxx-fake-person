param([ValidateSet('Rules','Assets','Check','Map')][string]$Mode='Rules',
      [switch]$CultivatedSoil, [switch]$GrassSources)
$ErrorActionPreference='Stop'
if (($CultivatedSoil -or $GrassSources) -and $Mode -notin @('Assets','Check')) {
    throw 'Outdoor source checks require Assets or Check.'
}
# Keep the existing guards, E: run directory, compiler settings and calendar objects.
. "$PSScriptRoot/native-pc.ps1" -Action Rules
if ($Mode -in @('Assets','Check')) {
    & node "$root/tools/estate-hen-bind.mjs" $run
    if ($LASTEXITCODE) { throw 'Hen clip export failed' }
    $env:PINEVEIL_CHECK_DIR=$run
    $env:PINEVEIL_OUTDOOR_MODE=$Mode
    $env:PINEVEIL_CULTIVATED_SOIL=[int]$CultivatedSoil.IsPresent
    $env:PINEVEIL_GRASS_SOURCES=[int]$GrassSources.IsPresent
    $options=@($project,'-run=pythonscript',"-script=$root/Unreal/Content/Python/outdoor_assets.py",
        '-DisablePlugins=MetaHumanCharacter','-NullRHI','-NoShaderCompile')
    Invoke-GameCheck "$Engine/Binaries/Win64/UnrealEditor-Cmd.exe" $options 4400 420
    $report=Get-Content "$run/outdoor.json" -Raw | ConvertFrom-Json
    if (!$report.ok) { throw $report.error }
    if ($CultivatedSoil -and !$report.cultivatedSoil.material) { throw 'Missing cultivated material report' }
    if ($GrassSources -and !$report.grass.contentVerified) { throw 'Missing grass source report' }
    Get-Content "$run/outdoor.json" -Raw
    return
}
$parts=@($modules | Where-Object { $_ -notlike '*/ManorRules.bc' })
foreach ($name in @('ManorWeather','ManorEcology','ManorEcologySave','ManorCrops','ManorCropSave','ManorEcologyRules')) {
    $source=if ($name -eq 'ManorEcologyRules') { "$root/Unreal/Tests/$name.cpp" } else { "$src/$name.cpp" }
    & "$Llvm/clang++.exe" -std=c++20 -Wall -Wextra -Werror -fno-exceptions -fno-rtti -fno-math-errno -O2 -I $src -emit-llvm -c $source -o "$run/$name.bc"
    if ($LASTEXITCODE) { throw "$name compile failed" }
    $parts+="$run/$name.bc"
}
& "$Llvm/llvm-link.exe" @parts -o "$run/Ecology.bc"
if ($LASTEXITCODE) { throw 'Ecology link failed' }
$sample=& "$Llvm/lli.exe" "$run/Ecology.bc"
if ($LASTEXITCODE) { throw "ManorEcologyRules.cpp check failed, line or process code $LASTEXITCODE" }
$sample | Set-Content -Encoding ascii "$run/ecology.json"
Write-Output $sample
Write-Output 'PASS C++ ecology (LLVM only, no rendered frames)'
if ($Mode -eq 'Map') {
    $env:PINEVEIL_CHECK_DIR=$run
    $options=@($project,'/Game/Pineveil/Daily/Dusk?game=/Script/Engine.GameModeBase','-game',
        '-NullRHI','-NoShaderCompile','-DisablePlugins=MetaHumanCharacter','-ForceEnablePython',
        "-ExecutePythonScript=$root/Unreal/Content/Python/outdoor_world.py")
    Invoke-GameCheck "$Engine/Binaries/Win64/UnrealEditor-Cmd.exe" $options 4400 420
    $report=Get-Content "$run/outdoor-world.json" -Raw | ConvertFrom-Json
    if (!$report.ok) { throw $report.error }
    $report | Select-Object ok,rendered,wetness,support,clips | Format-List
}
