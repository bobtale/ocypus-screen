' Starts ocypus-screen without a console window (used for autostart).
' Log: ocypus-screen.log in the project folder.
Set fso = CreateObject("Scripting.FileSystemObject")
root = fso.GetParentFolderName(fso.GetParentFolderName(WScript.ScriptFullName))
Set sh = CreateObject("WScript.Shell")
sh.CurrentDirectory = root
sh.Run "cmd /c node src\main.js > ocypus-screen.log 2>&1", 0, False
