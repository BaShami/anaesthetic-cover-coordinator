# Add bundled Node 24 to PATH for this shell session
$nodeDir = "C:\Users\TimothySabelanga\Downloads\zvangu\node-v24.16.0-win-x64"
$env:PATH = "$nodeDir;$env:PATH"
Write-Host "Using node: $(node -v) npm: $(npm -v)"
