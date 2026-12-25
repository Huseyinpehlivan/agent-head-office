# Agent Head Office — Native Windows Start / Stop Control Window
# Launched silently via Agent-Head-Office.vbs (Desktop shortcut: HeadOffice)

Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
[System.Windows.Forms.Application]::EnableVisualStyles()

$projectRoot = Split-Path -Parent $PSScriptRoot
$serverEntry = Join-Path $projectRoot "dist\server\server\index.js"
$iconPath    = Join-Path $projectRoot "assets\headoffice.ico"
$pidFile     = Join-Path $env:USERPROFILE ".claude-pulse\server.pid"
$port        = if ($env:PORT) { $env:PORT } else { "1453" }
$dashboardUrl = "http://localhost:$port"
$healthUrl    = "http://127.0.0.1:$port/api/health"

function Test-ServerRunning {
    try {
        $req = [System.Net.WebRequest]::Create($healthUrl)
        $req.Timeout = 700
        $resp = $req.GetResponse()
        $ok = ($resp.StatusCode -eq 200)
        $resp.Close()
        return $ok
    } catch {
        return $false
    }
}

function Stop-HeadOfficeServer {
    $stopped = $false
    if (Test-Path $pidFile) {
        try {
            $pidText = (Get-Content $pidFile -Raw -ErrorAction SilentlyContinue).Trim()
            if ($pidText -match '^\d+$') {
                Stop-Process -Id ([int]$pidText) -Force -ErrorAction SilentlyContinue
                $stopped = $true
            }
            Remove-Item $pidFile -Force -ErrorAction SilentlyContinue
        } catch {}
    }

    # Also stop any LISTENING process on the configured port
    try {
        $lines = netstat -ano 2>$null | Select-String ":$port\s" | Select-String "LISTENING"
        foreach ($line in $lines) {
            $parts = ($line.ToString().Trim() -split '\s+')
            $p = $parts[$parts.Length - 1]
            if ($p -match '^\d+$' -and [int]$p -gt 0) {
                Stop-Process -Id ([int]$p) -Force -ErrorAction SilentlyContinue
                $stopped = $true
            }
        }
    } catch {}

    return $stopped
}

function Start-HeadOfficeServer {
    if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
        [System.Windows.Forms.MessageBox]::Show(
            "Node.js (20+) was not found in PATH.`nPlease install Node.js from https://nodejs.org",
            "Agent Head Office",
            [System.Windows.Forms.MessageBoxButtons]::OK,
            [System.Windows.Forms.MessageBoxIcon]::Error
        ) | Out-Null
        return $false
    }

    if (-not (Test-Path (Join-Path $projectRoot "node_modules")) -or -not (Test-Path $serverEntry)) {
        $msg = "Dependencies or build output are missing.`nRun first-time setup (npm install & npm run build) now?"
        $ans = [System.Windows.Forms.MessageBox]::Show(
            $msg,
            "Agent Head Office",
            [System.Windows.Forms.MessageBoxButtons]::YesNo,
            [System.Windows.Forms.MessageBoxIcon]::Question
        )
        if ($ans -ne [System.Windows.Forms.DialogResult]::Yes) {
            return $false
        }
        $setupCmd = "cd /d `"$projectRoot`" && (if not exist node_modules call npm install) && call npm run build"
        $proc = Start-Process -FilePath "cmd.exe" -ArgumentList "/c $setupCmd" -WorkingDirectory $projectRoot -Wait -PassThru
        if ($proc.ExitCode -ne 0 -or -not (Test-Path $serverEntry)) {
            [System.Windows.Forms.MessageBox]::Show(
                "Build failed. Please check the project folder and run 'npm run build' manually.",
                "Agent Head Office",
                [System.Windows.Forms.MessageBoxButtons]::OK,
                [System.Windows.Forms.MessageBoxIcon]::Error
            ) | Out-Null
            return $false
        }
    }

    $psi = New-Object System.Diagnostics.ProcessStartInfo
    $psi.FileName = "node"
    $psi.Arguments = "`"$serverEntry`""
    $psi.WorkingDirectory = $projectRoot
    $psi.UseShellExecute = $false
    $psi.CreateNoWindow = $true
    $psi.EnvironmentVariables["PORT"] = $port
    [System.Diagnostics.Process]::Start($psi) | Out-Null

    # Wait briefly for health endpoint
    for ($i = 0; $i -lt 16; $i++) {
        Start-Sleep -Milliseconds 250
        if (Test-ServerRunning) {
            Start-Process $dashboardUrl
            return $true
        }
    }
    Start-Process $dashboardUrl
    return $true
}

# --- Build Modern Dark Native Window ---
$form = New-Object System.Windows.Forms.Form
$form.Text = "HeadOffice Control"
$form.Size = New-Object System.Drawing.Size(390, 275)
$form.StartPosition = "CenterScreen"
$form.FormBorderStyle = "FixedDialog"
$form.MaximizeBox = $false
$form.BackColor = [System.Drawing.Color]::FromArgb(13, 17, 26)
$form.ForeColor = [System.Drawing.Color]::FromArgb(241, 245, 249)
if (Test-Path $iconPath) {
    try { $form.Icon = New-Object System.Drawing.Icon($iconPath) } catch {}
}

$titleLbl = New-Object System.Windows.Forms.Label
$titleLbl.Text = "Agent Head Office"
$titleLbl.Font = New-Object System.Drawing.Font("Segoe UI", 14, [System.Drawing.FontStyle]::Bold)
$titleLbl.ForeColor = [System.Drawing.Color]::FromArgb(56, 189, 248)
$titleLbl.Location = New-Object System.Drawing.Point(22, 18)
$titleLbl.AutoSize = $true
$form.Controls.Add($titleLbl)

$subLbl = New-Object System.Windows.Forms.Label
$subLbl.Text = "Local 3D AI Agent Virtual Office  |  127.0.0.1:$port"
$subLbl.Font = New-Object System.Drawing.Font("Segoe UI", 8.5)
$subLbl.ForeColor = [System.Drawing.Color]::FromArgb(148, 163, 184)
$subLbl.Location = New-Object System.Drawing.Point(24, 46)
$subLbl.AutoSize = $true
$form.Controls.Add($subLbl)

$statusPanel = New-Object System.Windows.Forms.Panel
$statusPanel.Location = New-Object System.Drawing.Point(22, 76)
$statusPanel.Size = New-Object System.Drawing.Size(330, 38)
$statusPanel.BackColor = [System.Drawing.Color]::FromArgb(22, 30, 46)
$form.Controls.Add($statusPanel)

$statusLbl = New-Object System.Windows.Forms.Label
$statusLbl.Text = "Checking status..."
$statusLbl.Font = New-Object System.Drawing.Font("Segoe UI Semibold", 9.5)
$statusLbl.ForeColor = [System.Drawing.Color]::FromArgb(203, 213, 225)
$statusLbl.Location = New-Object System.Drawing.Point(12, 9)
$statusLbl.AutoSize = $true
$statusPanel.Controls.Add($statusLbl)

$startBtn = New-Object System.Windows.Forms.Button
$startBtn.Text = "START"
$startBtn.Font = New-Object System.Drawing.Font("Segoe UI", 10.5, [System.Drawing.FontStyle]::Bold)
$startBtn.Location = New-Object System.Drawing.Point(22, 130)
$startBtn.Size = New-Object System.Drawing.Size(158, 44)
$startBtn.FlatStyle = "Flat"
$startBtn.FlatAppearance.BorderSize = 0
$startBtn.BackColor = [System.Drawing.Color]::FromArgb(16, 185, 129)
$startBtn.ForeColor = [System.Drawing.Color]::White
$startBtn.Cursor = [System.Windows.Forms.Cursors]::Hand
$form.Controls.Add($startBtn)

$stopBtn = New-Object System.Windows.Forms.Button
$stopBtn.Text = "STOP"
$stopBtn.Font = New-Object System.Drawing.Font("Segoe UI", 10.5, [System.Drawing.FontStyle]::Bold)
$stopBtn.Location = New-Object System.Drawing.Point(194, 130)
$stopBtn.Size = New-Object System.Drawing.Size(158, 44)
$stopBtn.FlatStyle = "Flat"
$stopBtn.FlatAppearance.BorderSize = 0
$stopBtn.BackColor = [System.Drawing.Color]::FromArgb(225, 29, 72)
$stopBtn.ForeColor = [System.Drawing.Color]::White
$stopBtn.Cursor = [System.Windows.Forms.Cursors]::Hand
$form.Controls.Add($stopBtn)

$openBtn = New-Object System.Windows.Forms.Button
$openBtn.Text = "Open Dashboard ($dashboardUrl)"
$openBtn.Font = New-Object System.Drawing.Font("Segoe UI", 9, [System.Drawing.FontStyle]::Bold)
$openBtn.Location = New-Object System.Drawing.Point(22, 184)
$openBtn.Size = New-Object System.Drawing.Size(330, 34)
$openBtn.FlatStyle = "Flat"
$openBtn.FlatAppearance.BorderColor = [System.Drawing.Color]::FromArgb(56, 189, 248)
$openBtn.FlatAppearance.BorderSize = 1
$openBtn.BackColor = [System.Drawing.Color]::FromArgb(15, 23, 42)
$openBtn.ForeColor = [System.Drawing.Color]::FromArgb(125, 211, 252)
$openBtn.Cursor = [System.Windows.Forms.Cursors]::Hand
$form.Controls.Add($openBtn)

function Update-UiStatus {
    $running = Test-ServerRunning
    if ($running) {
        $statusLbl.Text = "ONLINE  -  Running on $dashboardUrl"
        $statusLbl.ForeColor = [System.Drawing.Color]::FromArgb(52, 211, 153)
        $startBtn.Enabled = $false
        $startBtn.BackColor = [System.Drawing.Color]::FromArgb(30, 58, 52)
        $stopBtn.Enabled = $true
        $stopBtn.BackColor = [System.Drawing.Color]::FromArgb(225, 29, 72)
        $openBtn.Enabled = $true
    } else {
        $statusLbl.Text = "OFFLINE  -  Server stopped"
        $statusLbl.ForeColor = [System.Drawing.Color]::FromArgb(251, 113, 133)
        $startBtn.Enabled = $true
        $startBtn.BackColor = [System.Drawing.Color]::FromArgb(16, 185, 129)
        $stopBtn.Enabled = $false
        $stopBtn.BackColor = [System.Drawing.Color]::FromArgb(63, 30, 42)
        $openBtn.Enabled = $false
    }
}

$startBtn.Add_Click({
    $startBtn.Enabled = $false
    $statusLbl.Text = "Starting HeadOffice server..."
    $statusLbl.ForeColor = [System.Drawing.Color]::FromArgb(56, 189, 248)
    $form.Refresh()
    Start-HeadOfficeServer | Out-Null
    Update-UiStatus
})

$stopBtn.Add_Click({
    $stopBtn.Enabled = $false
    $statusLbl.Text = "Stopping HeadOffice server..."
    $statusLbl.ForeColor = [System.Drawing.Color]::FromArgb(251, 191, 36)
    $form.Refresh()
    Stop-HeadOfficeServer | Out-Null
    Start-Sleep -Milliseconds 400
    Update-UiStatus
})

$openBtn.Add_Click({
    Start-Process $dashboardUrl
})

$timer = New-Object System.Windows.Forms.Timer
$timer.Interval = 2000
$timer.Add_Tick({ Update-UiStatus })
$timer.Start()

$form.Add_Shown({ Update-UiStatus })
$form.Add_FormClosed({ $timer.Stop(); $timer.Dispose() })

[void]$form.ShowDialog()
