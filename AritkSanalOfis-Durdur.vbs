' Arıtk Sanal Ofis — Arka Plan Sunucusunu Temiz Durdurucu

Option Explicit

Dim shell, fso, pidPath, pidText
Set shell = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")

pidPath = shell.ExpandEnvironmentStrings("%USERPROFILE%") & "\.claude-pulse\server.pid"

If fso.FileExists(pidPath) Then
  pidText = Trim(fso.OpenTextFile(pidPath, 1).ReadAll)
  If IsNumeric(pidText) Then
    shell.Run "taskkill /PID " & pidText & " /F", 0, True
  End If
  On Error Resume Next
  fso.DeleteFile pidPath, True
  On Error GoTo 0
  MsgBox "Aritk Sanal Ofis arka plan sunucusu durduruldu.", vbInformation, "Aritk Sanal Ofis"
Else
  MsgBox "Calisan bir Aritk Sanal Ofis arka plan sunucusu bulunamadi.", vbInformation, "Aritk Sanal Ofis"
End If
