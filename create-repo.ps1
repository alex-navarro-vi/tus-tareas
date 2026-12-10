# GitHub repository creation script
# Run this in PowerShell

Write-Host "Enter your GitHub Personal Access Token (with repo scope):" -NoNewline
$token = Read-Host -AsSecureString
$token = [System.Runtime.InteropServices.Marshal]::PtrToStringAuto([System.Runtime.InteropServices.Marshal]::SecureStringToBSTR($token))

$headers = @{
    Authorization = "token $token"
    Accept = "application/vnd.github.v3+json"
}

$body = @{
    name = "tus-tareas"
    private = $false
    has_issues = $true
    has_projects = $true
    has_wiki = $true
    auto_init = $false
} | ConvertTo-Json

Write-Host "Creating repository..."
try {
    $result = Invoke-RestMethod -Uri "https://api.github.com/user/repos" -Method POST -Headers $headers -Body $body -ErrorAction Stop
    Write-Host "Repository created: $($result.html_url)"
} catch {
    Write-Error "Failed to create repository: $($_.Exception.Message)"
    if ($_.Exception.Response) {
        $stream = $_.Exception.Response.GetResponseStream()
        $reader = New-Object System.IO.StreamReader($stream)
        $responseBody = $reader.ReadToEnd()
        Write-Error "Response: $responseBody"
    }
    exit 1
}