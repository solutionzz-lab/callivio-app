Get-ChildItem -Path 'a:\\New folder\\callivio' -Recurse -Include *.tsx,*.ts,*.json,*.md -File |
ForEach-Object {
  $content = Get-Content -Path $_.FullName -Raw
  $new = $content -replace 'LobbyStack','Callivio'
  if ($new -ne $content) {
    Set-Content -Path $_.FullName -Value $new -Force
    Write-Host "Updated $($_.FullName)"
  }
}