$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot
$env:Path += ";$env:USERPROFILE\.cargo\bin"
if (-not (Get-Command cargo -ErrorAction SilentlyContinue)) {
    winget install Rustlang.Rustup
    winget install Microsoft.VisualStudio.2022.BuildTools --override "--wait --passive --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended"
}
Stop-Process -Name stage -ErrorAction SilentlyContinue
cargo build --release
if ($LASTEXITCODE -ne 0) {
    cmd /c "cargo build --release 2>&1" | Select-String "^error" -Context 0,12 | Out-String | Set-Clipboard
    throw "BUILD FAILED. The error is copied: press Ctrl+V in the chat."
}
$dir = "$env:LOCALAPPDATA\Stage"
New-Item -ItemType Directory -Force $dir | Out-Null
Start-Sleep 1
Copy-Item target\release\stage.exe $dir -Force
$shell = New-Object -ComObject WScript.Shell
foreach ($p in [Environment]::GetFolderPath('Desktop'), [Environment]::GetFolderPath('Programs')) {
    $s = $shell.CreateShortcut("$p\Stage.lnk"); $s.TargetPath = "$dir\stage.exe"; $s.Save()
}
Start-Process "$dir\stage.exe"
