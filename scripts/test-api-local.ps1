# Local API smoke tests (dev server must be running on port 3000)
$base = "http://localhost:3000"

Write-Host "1. Inbound (new messageId)..."
$body = @{
  from = "+27821000001"
  messageId = "test-$(Get-Date -Format 'yyyyMMddHHmmss')"
  type = "text"
  text = "Busy Friday 10am to noon"
  interactiveReplyId = $null
  timestamp = (Get-Date).ToUniversalTime().ToString("o")
} | ConvertTo-Json
Invoke-RestMethod -Uri "$base/api/whatsapp/inbound" -Method POST -ContentType "application/json" -Body $body

Write-Host "2. Weekly job wrong secret (expect 401)..."
try {
  Invoke-RestMethod -Uri "$base/api/jobs/weekly-prompt" -Method POST -Headers @{ "x-job-secret" = "wrong" }
} catch {
  Write-Host "  Got expected error: $($_.Exception.Response.StatusCode)"
}

Write-Host "Done."
