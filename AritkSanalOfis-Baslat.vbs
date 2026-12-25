' Aritk Sanal Ofis - Penceresiz (Arka Plan) Windows Baslatici
' Cift tiklandiginda CMD penceresi acmadan sunucuyu arka planda baslatir ve tarayiciyi acar.

Option Explicit

Dim shell, fso, scriptDir, serverEntry, url, http, isRunning
Set shell = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")

scriptDir = fso.GetParentFolderName(WScript.ScriptFullName)
serverEntry = scriptDir & "\dist\server\server\index.js"
url = "http://localhost:1453"

If Not fso.FileExists(serverEntry) Then
  MsgBox "Derleme bulunamadi! Lutfen once proje klasorunde 'npm run build' calistirin.", vbExclamation, "Aritk Sanal Ofis"
  WScript.Quit 1
End If

' Sunucu zaten calisiyorsa tekrar baslatma, direkt tarayiciyi ac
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
  shell.CurrentDirectory = scriptDir
  shell.Environment("Process")("PORT") = "1453"
  ' 0 = tamamen gizli pencere (CMD gorunmez), False = bekleme
  shell.Run "node """ & serverEntry & """", 0, False
  WScript.Sleep 1500
End If

' Varsayilan tarayicida paneli ac
shell.Run url, 1, False
