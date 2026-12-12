# Scraper de vacantes publicadas en Get on Board (Chile).
# Fuente: https://www.getonbrd.com/empleos-chile
# robots.txt de Get on Board: "User-agent: * / Allow: /" con Content-Signal search=yes
# (permite indexar y mostrar enlaces + extractos breves, que es lo que hacemos aqui).
# Uso:  pwsh ./scripts/scrape.ps1      (o powershell en Windows)
# Salida: data/vacantes_scraping.json y data/vacantes_scraping.csv

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$outDir = Join-Path $root 'data'
New-Item -ItemType Directory -Force -Path $outDir | Out-Null

$source = 'https://www.getonbrd.com/empleos-chile'
$html = (Invoke-WebRequest -Uri $source -UseBasicParsing -Headers @{ 'User-Agent' = 'Mozilla/5.0 (prototipo academico MBA)' }).Content

function Clean([string]$s) {
  if (-not $s) { return '' }
  $s = [regex]::Replace($s, '<[^>]+>', ' ')
  $s = [System.Net.WebUtility]::HtmlDecode($s)
  return ([regex]::Replace($s, '\s+', ' ')).Trim()
}

# Cada vacante es un <a class="results-item ..."> ... </a>
$items = [regex]::Matches($html, '<a class="results-item[^"]*"(?<attrs>[^>]*)>(?<body>.*?)</a>', 'Singleline')
$rows = New-Object System.Collections.Generic.List[object]
$seen = @{}

foreach ($it in $items) {
  $attrs = $it.Groups['attrs'].Value
  $body  = $it.Groups['body'].Value
  $url = [regex]::Match($attrs, 'href="([^"]+)"').Groups[1].Value
  if (-not $url -or $seen.ContainsKey($url)) { continue }
  $seen[$url] = $true

  $titulo  = Clean ([regex]::Match($body, '<strong class="pr-3">(.*?)</strong>', 'Singleline').Groups[1].Value)
  $jornada = Clean ([regex]::Match($body, '</strong>\s*<span class="opacity-half">(.*?)</span>', 'Singleline').Groups[1].Value)
  $empresa = Clean ([regex]::Match($body, '<div class="size0[^"]*">\s*<strong>(.*?)</strong>', 'Singleline').Groups[1].Value)
  $locBlock = [regex]::Match($body, '<span class="location">(.*?)</span>\s*</span>\s*</span>', 'Singleline').Groups[1].Value
  $locBlock = [regex]::Replace($locBlock, '<div class="location-tooltip-content.*?</div>', '', 'Singleline')
  $ubicacion = Clean $locBlock
  $resumen = Clean ([regex]::Match($attrs, 'title="([^"]*)"').Groups[1].Value)
  $perks = ([regex]::Matches($body, 'icon perk-[^"]*" title="([^"]+)"') | ForEach-Object { $_.Groups[1].Value }) -join '; '
  $categoria = ''
  $cm = [regex]::Match($url, '/jobs/([^/]+)/')
  if ($cm.Success) { $categoria = $cm.Groups[1].Value }

  # Fecha de publicación: la ficha de cada aviso la declara en <time itemprop="datePosted">. Pausa breve entre solicitudes.
  $publicada = ''
  try {
    Start-Sleep -Milliseconds 400
    $page = (Invoke-WebRequest -Uri $url -UseBasicParsing -Headers @{ 'User-Agent' = 'RadarEmpleo-Lab/1.0 (proyecto academico)' } -TimeoutSec 20).Content
    $dm = [regex]::Match($page, 'datetime="([^"]+)"\s+itemprop="datePosted"')
    if ($dm.Success) { $publicada = $dm.Groups[1].Value }
  } catch { }

  $rows.Add([pscustomobject]@{
    publicada = $publicada
    titulo    = $titulo
    empresa   = $empresa
    jornada   = $jornada
    ubicacion = $ubicacion
    categoria = $categoria
    beneficios = $perks
    resumen   = $resumen
    url       = $url
  })
}

$meta = [pscustomobject]@{
  fuente       = $source
  extraido_el  = (Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ssZ')
  total        = $rows.Count
  vacantes     = $rows
}

$jsonPath = Join-Path $outDir 'vacantes_scraping.json'
$csvPath  = Join-Path $outDir 'vacantes_scraping.csv'
$utf8 = New-Object System.Text.UTF8Encoding($false)
[System.IO.File]::WriteAllText($jsonPath, ($meta | ConvertTo-Json -Depth 5), $utf8)
[System.IO.File]::WriteAllText($csvPath, (($rows | ConvertTo-Csv -NoTypeInformation) -join "`n"), $utf8)
Write-Host "OK: $($rows.Count) vacantes -> $jsonPath"
