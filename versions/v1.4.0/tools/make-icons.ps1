# 生成扩展图标（16 / 48 / 128）—— 需要 Windows + System.Drawing
param(
  [string]$OutDir = "$PSScriptRoot\..\icons"
)

Add-Type -AssemblyName System.Drawing

function New-RoundRectPath([float]$x, [float]$y, [float]$w, [float]$h, [float]$r) {
  $p = New-Object System.Drawing.Drawing2D.GraphicsPath
  $d = $r * 2
  $p.AddArc($x, $y, $d, $d, 180, 90)
  $p.AddArc($x + $w - $d, $y, $d, $d, 270, 90)
  $p.AddArc($x + $w - $d, $y + $h - $d, $d, $d, 0, 90)
  $p.AddArc($x, $y + $h - $d, $d, $d, 90, 90)
  $p.CloseFigure()
  return $p
}

if (-not (Test-Path $OutDir)) { New-Item -ItemType Directory -Force -Path $OutDir | Out-Null }

foreach ($s in 16, 48, 128) {
  $bmp = New-Object System.Drawing.Bitmap($s, $s, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.Clear([System.Drawing.Color]::Transparent)

  $rect = New-Object System.Drawing.Rectangle(0, 0, $s, $s)
  $c1 = [System.Drawing.Color]::FromArgb(255, 82, 150, 255)
  $c2 = [System.Drawing.Color]::FromArgb(255, 26, 70, 214)
  $brush = New-Object System.Drawing.Drawing2D.LinearGradientBrush($rect, $c1, $c2, 45.0)
  $path = New-RoundRectPath 0 0 $s $s ([math]::Round($s * 0.26, 2))
  $g.FillPath($brush, $path)

  # 白色四角框（表示“适应窗口”）
  $penW = [math]::Max(1.3, $s * 0.072)
  $pen = New-Object System.Drawing.Pen([System.Drawing.Color]::White, $penW)
  $pen.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
  $pen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
  $pen.LineJoin = [System.Drawing.Drawing2D.LineJoin]::Round

  $m = $s * 0.29
  $len = $s * 0.17
  $M = [float]$m
  $E = [float]($s - $m)
  $L = [float]$len

  $groups = @(
    @(@(($M + $L), $M), @($M, $M), @($M, ($M + $L))),
    @(@(($E - $L), $M), @($E, $M), @($E, ($M + $L))),
    @(@($M, ($E - $L)), @($M, $E), @(($M + $L), $E)),
    @(@($E, ($E - $L)), @($E, $E), @(($E - $L), $E))
  )

  foreach ($grp in $groups) {
    $pts = New-Object 'System.Drawing.PointF[]' $grp.Count
    for ($i = 0; $i -lt $grp.Count; $i++) {
      $pts[$i] = New-Object System.Drawing.PointF([float]$grp[$i][0], [float]$grp[$i][1])
    }
    $g.DrawLines($pen, $pts)
  }
  $out = Join-Path $OutDir "icon$s.png"
  $bmp.Save($out, [System.Drawing.Imaging.ImageFormat]::Png)

  $pen.Dispose(); $brush.Dispose(); $path.Dispose(); $g.Dispose(); $bmp.Dispose()
  Write-Output "created $out"
}
