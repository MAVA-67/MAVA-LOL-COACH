' Lanzador silencioso sin ventana de consola CMD (como Itero / Blitz)
Set fso = CreateObject("Scripting.FileSystemObject")
Set shell = CreateObject("WScript.Shell")
On Error Resume Next
Set procEnv = shell.Environment("PROCESS")
procEnv.Remove("ELECTRON_RUN_AS_NODE")
On Error GoTo 0
appDir = fso.GetParentFolderName(WScript.ScriptFullName)
shell.CurrentDirectory = appDir
electronExe = Chr(34) & appDir & "\node_modules\electron\dist\electron.exe" & Chr(34) & " " & Chr(34) & appDir & Chr(34)
shell.Run electronExe, 1, False
