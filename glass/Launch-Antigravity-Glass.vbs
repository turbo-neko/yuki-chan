' GeminiGlass Silent Launcher (Zero console window, Zero shortcut overwrite)
' Starts glass.mjs --watch hidden, then launches Antigravity with --remote-debugging-port=0
Option Explicit
Dim shell, fso, dir, nodeExe, agExe, cmd
Set shell = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")

dir = fso.GetParentFolderName(WScript.ScriptFullName)
nodeExe = "node.exe"
If fso.FileExists("C:\Program Files\nodejs\node.exe") Then nodeExe = "C:\Program Files\nodejs\node.exe"

agExe = shell.ExpandEnvironmentStrings("%LOCALAPPDATA%\Programs\antigravity\Antigravity.exe")
If Not fso.FileExists(agExe) Then
  agExe = shell.ExpandEnvironmentStrings("%LOCALAPPDATA%\Programs\Antigravity\Antigravity.exe")
End If

If fso.FileExists(agExe) Then
  shell.Run Chr(34) & agExe & Chr(34) & " --remote-debugging-port=0", 1, False
End If

shell.CurrentDirectory = dir
cmd = Chr(34) & nodeExe & Chr(34) & " " & Chr(34) & fso.BuildPath(dir, "glass.mjs") & Chr(34) & " --watch"
shell.Run cmd, 0, False
