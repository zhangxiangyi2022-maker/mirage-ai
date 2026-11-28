@echo off
chcp 65001 >nul
powershell -NoProfile -ExecutionPolicy Bypass -Command "$dir = '%~dp0'.TrimEnd('\'); $ico = Join-Path $dir 'public\mirageai.ico'; $vbs = Join-Path $dir 'MirageAI.vbs'; $ws = New-Object -ComObject WScript.Shell; $lnk = $ws.CreateShortcut((Join-Path ([Environment]::GetFolderPath('Desktop')) 'MirageAI.lnk')); $lnk.TargetPath = 'wscript.exe'; $lnk.Arguments = '\"' + $vbs + '\"'; $lnk.WorkingDirectory = $dir; if (Test-Path $ico) { $lnk.IconLocation = $ico + ',0' }; $lnk.Description = 'MirageAI - 桌面 AI 动态壁纸皮肤引擎'; $lnk.Save(); Start-Process wscript.exe ('\"' + $vbs + '\"')"
echo 已创建桌面快捷方式并启动 MirageAI（Alt+Q 随时老板键还原）！
timeout /t 2 >nul
