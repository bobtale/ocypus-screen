' Starts ocypus-screen without a console window (used by start.cmd and by the logon task with --autostart).
' Arguments are passed on to src\main.js. Log: ocypus-screen.log in the project folder.
Set fso = CreateObject("Scripting.FileSystemObject")
root = fso.GetParentFolderName(fso.GetParentFolderName(WScript.ScriptFullName))
Set sh = CreateObject("WScript.Shell")
sh.CurrentDirectory = root
args = ""
For Each a In WScript.Arguments
  args = args & " " & a
Next
sh.Run "cmd /c node src\main.js" & args & " > ocypus-screen.log 2>&1", 0, False
