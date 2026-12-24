# 一键增量同步最新投放战报/简历修改至 dist 并推送 GitHub（触发阿里云 ESA Pages 自动发布）
$ErrorActionPreference = "Stop"
Set-Location -LiteralPath $PSScriptRoot

Write-Host "`n[1/3] 同步最新 PDF 简历、网页资源与投放数据案例到 dist/ ..." -ForegroundColor Cyan
python .\scripts\build-resume-pdf.py
python .\scripts\build-deploy.py

Write-Host "`n[2/3] 提交变更至 Git ..." -ForegroundColor Cyan
git add esa.jsonc dist/
git commit -m "chore: update resume portfolio & campaign cases ($(Get-Date -Format 'yyyy-MM-dd HH:mm'))"

Write-Host "`n[3/3] 推送至 GitHub（阿里云 ESA Pages 将自动重新部署）..." -ForegroundColor Cyan
git push

Write-Host "`n已推送完成！约 30-60 秒后公网链接将自动生效。" -ForegroundColor Green
