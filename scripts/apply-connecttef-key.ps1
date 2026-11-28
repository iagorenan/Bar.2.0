$ErrorActionPreference = "Stop"
$key = (Get-Content "C:\Users\iagor\Desktop\Bar.2.0\.connecttef_key" -Raw).Trim()
if ([string]::IsNullOrWhiteSpace($key)) { Write-Error "Key vazia em .connecttef_key"; exit 1 }
$env:CONNECTTEF_API_KEY = $key
ssh -i "$env:USERPROFILE\.ssh\mesaos_deploy" -o BatchMode=yes lotustelecom@100.74.62.94 "bash /tmp/apply-connecttef-key.sh"
