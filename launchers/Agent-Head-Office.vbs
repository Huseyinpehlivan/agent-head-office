' Agent Head Office - HeadOffice Control Panel Launcher (Start / Stop Window)
' Double-click (or use the Desktop "HeadOffice" shortcut) to open the Start / Stop control window without a console window.

Option Explicit

Dim shell, fso, scriptDir, projectRoot, psScript, cmd
Set shell = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")

scriptDir = fso.GetParentFolderName(WScript.ScriptFullName)
projectRoot = fso.GetParentFolderName(scriptDir)
psScript = projectRoot & "\scripts\control-panel.ps1"

If Not fso.FileExists(psScript) Then
  MsgBox "Control panel script not found: " & psScript, vbExclamation, "Agent Head Office"
  WScript.Quit 1
End If

shell.CurrentDirectory = projectRoot
cmd = "powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -STA -File """ & psScript & """"
shell.Run cmd, 0, False
