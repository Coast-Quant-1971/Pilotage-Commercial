$ErrorActionPreference = 'Stop'
$taskName = 'Exports Dynamics Pichet'
Get-ScheduledTask -TaskPath '\' -TaskName $taskName | Out-Null

$scheme = 'pilotage-commercial-dynamics'
$key = "HKCU:\Software\Classes\$scheme"
$commandKey = Join-Path $key 'shell\open\command'
$powerShell = Join-Path $PSHOME 'powershell.exe'
if (!(Test-Path -LiteralPath $powerShell)) {
    $powerShell = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
}

# The registered command ignores the URI entirely and runs only the fixed scheduled task.
$handler = @'
Add-Type -AssemblyName System.Windows.Forms
$answer = [System.Windows.Forms.MessageBox]::Show(
    'Lancer les exports Dynamics pour le Pilotage commercial ?',
    'Pilotage commercial',
    [System.Windows.Forms.MessageBoxButtons]::YesNo,
    [System.Windows.Forms.MessageBoxIcon]::Question
)
if ($answer -ne [System.Windows.Forms.DialogResult]::Yes) { exit 0 }
& (Join-Path $env:SystemRoot 'System32\schtasks.exe') /Run /TN '\Exports Dynamics Pichet' | Out-Null
if ($LASTEXITCODE -ne 0) {
    [System.Windows.Forms.MessageBox]::Show(
        'Windows n’a pas pu lancer la tâche Exports Dynamics Pichet.',
        'Pilotage commercial'
    ) | Out-Null
    exit 1
}
'@
$encoded = [Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes($handler))
New-Item -Path $commandKey -Force | Out-Null
Set-Item -Path $key -Value 'URL:Pilotage commercial Dynamics'
New-ItemProperty -Path $key -Name 'URL Protocol' -Value '' -PropertyType String -Force | Out-Null
Set-Item -Path $commandKey -Value ('"{0}" -NoProfile -WindowStyle Hidden -EncodedCommand {1}' -f $powerShell, $encoded)
Write-Host 'Relais installé pour le compte Windows actuel.'
