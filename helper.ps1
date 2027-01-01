# Lets TwinPlay control other Windows apps through the system media controls.
# Listens on this computer only. Close the window to stop it.
$ErrorActionPreference = 'Stop'
$port = 47800

Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType = WindowsRuntime]
$asTask = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
    $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
} | Select-Object -First 1

function Await($operation, [type]$type) {
    $task = $asTask.MakeGenericMethod($type).Invoke($null, @($operation))
    if (-not $task.Wait(2000)) { throw 'Windows media call timed out' }
    $task.Result
}

$manager = Await ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager])

function Get-Sessions {
    $seen = @{}
    foreach ($session in $manager.GetSessions()) {
        $app = $session.SourceAppUserModelId
        $seen[$app] = 1 + $seen[$app]
        @{ id = "$app#$($seen[$app])"; app = $app; session = $session }
    }
}

function Get-State($session) {
    $playback = $session.GetPlaybackInfo()
    $timeline = $session.GetTimelineProperties()
    $playing = "$($playback.PlaybackStatus)" -eq 'Playing'
    $start = $timeline.StartTime.TotalSeconds
    $duration = $timeline.EndTime.TotalSeconds - $start
    $time = $timeline.Position.TotalSeconds - $start
    # Apps only report the position now and then, so estimate the time since.
    if ($playing -and $duration -gt 0) {
        $age = ([DateTimeOffset]::Now - $timeline.LastUpdatedTime).TotalSeconds
        $time = [Math]::Min($duration, $time + [Math]::Max(0, $age))
    }
    @{
        time     = $time
        duration = $duration
        seekable = ($duration -gt 0 -and $playback.Controls.IsPlaybackPositionEnabled)
        paused   = -not $playing
    }
}

$listener = [System.Net.HttpListener]::new()
$listener.Prefixes.Add("http://localhost:$port/")
$listener.Start()
Write-Host "TwinPlay helper is running. Leave this window open (minimise it if you like)."

while ($listener.IsListening) {
    $context = $listener.GetContext()
    $request = $context.Request
    $response = $context.Response
    try {
        $origin = $request.Headers['Origin']
        # Web pages must not be able to control your apps: only the extension may call this.
        if ($request.Headers['X-TwinPlay'] -ne '1' -or ($origin -and $origin -notmatch '^(chrome-)?extension://')) {
            $response.StatusCode = 403
            continue
        }
        $result = $null
        if ($request.Url.AbsolutePath -eq '/sessions') {
            $result = @(Get-Sessions | ForEach-Object {
                $title = ''
                try {
                    $title = (Await ($_.session.TryGetMediaPropertiesAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties])).Title
                } catch {}
                $state = Get-State $_.session
                @{ id = $_.id; app = $_.app; title = $title; duration = $state.duration }
            })
        }
        elseif ($request.Url.AbsolutePath -eq '/drive') {
            $reader = [System.IO.StreamReader]::new($request.InputStream)
            $command = $reader.ReadToEnd() | ConvertFrom-Json
            $match = Get-Sessions | Where-Object { $_.id -eq $command.id } | Select-Object -First 1
            if ($match) {
                $session = $match.session
                if ($null -ne $command.seek) {
                    $ticks = [long](($session.GetTimelineProperties().StartTime.TotalSeconds + $command.seek) * 10000000)
                    $null = Await ($session.TryChangePlaybackPositionAsync($ticks)) ([bool])
                }
                if ($command.pause) { $null = Await ($session.TryPauseAsync()) ([bool]) }
                if ($command.play) { $null = Await ($session.TryPlayAsync()) ([bool]) }
                $result = Get-State $session
            }
        }
        else {
            $response.StatusCode = 404
            continue
        }
        $bytes = [System.Text.Encoding]::UTF8.GetBytes((ConvertTo-Json -InputObject $result -Depth 3 -Compress))
        $response.ContentType = 'application/json'
        $response.OutputStream.Write($bytes, 0, $bytes.Length)
    }
    catch {
        Write-Host $_.Exception.Message
        try { $response.StatusCode = 500 } catch {}
    }
    finally {
        $response.Close()
    }
}
