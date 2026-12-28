param([string]$Name='Little Red Car',[string]$Opt='')
$w=Split-Path $PSScriptRoot; $s="$w\src"; $enc=New-Object Text.UTF8Encoding $false
function B64($p){[Convert]::ToBase64String([IO.File]::ReadAllBytes($p))}
$a="export const car='data:model/gltf-binary;base64,$(B64 "$w\car.glb")';`n"
if(Test-Path "$w\light.jpg"){$a+="export const light='data:image/jpeg;base64,$(B64 "$w\light.jpg")';`n"}else{$a+="export const light=null;`n"}
if(Test-Path "$w\world.glb"){$a+="export const world='data:model/gltf-binary;base64,$(B64 "$w\world.glb")';export const props=$([IO.File]::ReadAllText("$w\props.json"));`n"}else{$a+="export const world=null,props=null;`n"}
$u=if(Test-Path "$s\public.txt"){[IO.File]::ReadAllText("$s\public.txt").Trim()}else{""}; $a+="export const url='$u';`n"; [IO.File]::WriteAllText("$s\assets.js",$a,$enc)
if(-not(Test-Path "$s\node_modules\three")){New-Item -ItemType Directory -Force "$s\node_modules"|out-null; Copy-Item "$w\dl\three\package" "$s\node_modules\three" -Recurse}
& "$w\dl\_esbuild_win32-x64\package\esbuild.exe" "$s\game.js" --bundle --minify --format=iife --target=es2022 "--outfile=$w\bundle.js" --log-level=warning
if($LASTEXITCODE){throw 'bundle failed'}
$js=[IO.File]::ReadAllText("$w\bundle.js").Replace('</script','<\/script'); $h=[IO.File]::ReadAllText("$s\page.html")
$font=''; if(Test-Path "$w\font.woff2"){$font="@font-face{font-family:Baloo;font-weight:400 800;src:url(data:font/woff2;base64,$(B64 "$w\font.woff2"))}"}
$h=$h.Replace('/*FONT*/',$font).Replace('<script>/*GAME*/',"<script>window.__opt='$Opt'</script><script>/*GAME*/").Replace('/*GAME*/',$js); if(-not $Opt){$h=$h.Replace("<script>window.__opt=''</script>",'')}
[IO.File]::WriteAllText("$(Split-Path $w)\$Name.html",$h,$enc); "built {0:n0} KB" -f ($h.Length/1024)
