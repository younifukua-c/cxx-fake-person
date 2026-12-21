# Run with Windows PowerShell 5.1 and installed Mandarin OneCore voices.
param([switch]$MissingOnly)
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot)
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$synth = [Windows.Media.SpeechSynthesis.SpeechSynthesizer, Windows.Media.SpeechSynthesis, ContentType = WindowsRuntime]::new()
$streamType = [Windows.Media.SpeechSynthesis.SpeechSynthesisStream, Windows.Media.SpeechSynthesis, ContentType = WindowsRuntime]
$asTask = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
    $_.Name -eq 'AsTask' -and $_.IsGenericMethod -and $_.GetParameters().Count -eq 1 -and $_.GetGenericArguments().Count -eq 1
} | Select-Object -First 1
$voices = [Windows.Media.SpeechSynthesis.SpeechSynthesizer]::AllVoices
New-Item -ItemType Directory -Force -Path .work, public/voice | Out-Null
node --input-type=module -e "import fs from 'node:fs'; import './src/conversation.js'; import './src/characters.js'; import { voices } from './src/story.js'; fs.writeFileSync('.work/lines.json', JSON.stringify(voices))"
$lines = Get-Content .work/lines.json -Raw -Encoding UTF8 | ConvertFrom-Json
foreach ($line in $lines.PSObject.Properties) {
    if ($MissingOnly -and (Test-Path -LiteralPath "public/voice/$($line.Name).mp3")) { continue }
    $role, $words = $line.Value
    $voice = switch ($role) {
        woman { 'Yaoyao' }
        mother { 'Huihui' }
        radio { 'Huihui' }
        default { 'Kangkang' }
    }
    $synth.Voice = $voices | Where-Object DisplayName -Match $voice | Select-Object -First 1
    $task = $asTask.MakeGenericMethod($streamType).Invoke($null, @($synth.SynthesizeTextToStreamAsync($words)))
    $stream = [System.IO.WindowsRuntimeStreamExtensions]::AsStreamForRead($task.GetAwaiter().GetResult())
    $wav = [System.IO.File]::Create("$pwd/.work/voice.wav")
    $stream.CopyTo($wav)
    $wav.Dispose()
    $stream.Dispose()
    $filter = switch ($role) {
        'woman' { 'asetrate=15800,aresample=44100,atempo=0.97' }
        'man' { 'asetrate=14900,aresample=44100,atempo=0.91' }
        'dad' { 'asetrate=14000,aresample=44100,atempo=0.94,lowpass=f=2200' }
        'echo' { 'asetrate=14000,aresample=44100,atempo=0.94,lowpass=f=2200,aecho=0.86:0.86:82|280:0.52|0.22' }
        'radio' { 'highpass=f=510,lowpass=f=3200,acompressor=threshold=0.08:ratio=5:makeup=3' }
        default { 'aresample=44100' }
    }
    ffmpeg -loglevel error -y -i .work/voice.wav -af "$filter,highpass=f=90,lowpass=f=8000,aecho=0.88:0.9:60:0.12,loudnorm=I=-18:TP=-2:LRA=8" -ar 44100 -ac 1 -b:a 96k "public/voice/$($line.Name).mp3"
    if ($LASTEXITCODE) { throw $line.Name }
}
$synth.Dispose()
