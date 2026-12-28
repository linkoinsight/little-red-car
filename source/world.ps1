$w=Split-Path $PSScriptRoot; $env:Q=$args[1]
& "$env:LOCALAPPDATA\Programs\Blender 5.3\blender.exe" -b --factory-startup -P "$w\src\make_world.py" -- $args[0] *> "$w\world.log"
"END $LASTEXITCODE" | Add-Content "$w\world.log"
