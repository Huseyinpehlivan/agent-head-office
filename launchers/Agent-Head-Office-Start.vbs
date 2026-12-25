' Agent Head Office - Windowless Background Windows Launcher
' Double-click to start the local server silently and open the dashboard in your default browser.

Option Explicit

Dim shell, fso, scriptDir, projectRoot, serverEntry, url, http, isRunning
Set shell = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")

scriptDir = fso.GetParentFolderName(WScript.ScriptFullName)
projectRoot = fso.GetParentFolderName(scriptDir)
serverEntry = projectRoot & "\dist\server\server\index.js"
url = "http://localhost:1453"

If Not fso.FileExists(serverEntry) Then
  MsgBox "Build not found! Please run 'npm run build' in the project directory first.", vbExclamation, "Agent Head Office"
  WScript.Quit 1
End If

' If server is already running, just open the browser
isRunning = False
On Error Resume Next
Set http = CreateObject("MSXML2.XMLHTTP")
http.Open "GET", "http://127.0.0.1:1453/api/health", False
http.Send
If Err.Number = 0 And http.Status = 200 Then
  isRunning = True
End If
On Error GoTo 0

If Not isRunning Then
  shell.CurrentDirectory = projectRoot
  shell.Environment("Process")("PORT") = "1453"
  shell.Run "node """ & serverEntry & """", 0, False
  WScript.Sleep 1500
End If

shell.Run url, 1, False
