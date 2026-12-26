# .vibe/tools/check.ps1
# Vibe Coding 自进化体系 - 确定性收尾自检（L1 机器门 / K12 实例实现）
# 只读检查，不修改任何文件。
# 用法:
#   powershell -ExecutionPolicy Bypass -File .vibe\tools\check.ps1
#   powershell -File check.ps1 -Root <项目根目录>
#   powershell -File check.ps1 -Quiet
# 退出码: 0 = 无 FAIL（可含 WARN）；1 = 有 FAIL（不得宣布任务完成）；2 = 用法/环境错误
# CHECK_VERSION: 2026-10-13.1 —— C12 任务归档检查递归 docs/ 子目录（修归档件在 docs/已闭环/ 时误报"无归档"，消费副本 T057 实施计划实证）；.2 C20/C16 的 R/B 编号正则补左右边界（修十六进制哈希子串如 "3AB531CC" 被误判为悬空 B531，与 .4 的 T 编号左边界同源）；.1 C18 改动探测改以「git 非忽略文件集」为准（自动对齐 .gitignore，修运行时时序/同步文件被误计为产出改动）+ 抽出共用 Resolve-GitExe；.4 C19 编号正则加左边界 (?<![A-Za-z0-9])，消除词内子串误报（如 "SECRET123" 命中 "T123"）；.3 新增 C24 编码完整性（.vibe 下 .md 无 NUL/二进制污染）；.2 C11/C19 编号正则扩展支持 T-SC- 前缀（引入共享 $RX_TASKID，限定本体系号段、预留多前缀）；.1 C23「无 git 命令」分支由静默 PASS 改显式 WARN + git 解析改为 PATH→常见安装路径（第 3 处“静默跳过”复现）；.5 C19 豁免显式化（仅 backlog 且计数）+ 全局“跳过/豁免/无法判定”计数；.4 C17 判据修正（容忍 Markdown 装饰；无法判定的跳过分支由静默 PASS 改显式 WARN）；.3 新增 C23 收尾时工作区应干净（仅 .git 存在时启用；git 缺失静默跳过）；.2 新增 C22 架构文档新鲜度（源码结构指纹）；.1 修复 C18 跨零点假阳性：判据改为“最后产出改动日期 > 留痕日期”，探测排除 .vibe；.4 C12收紧；.3 C19作废；.2 C13暂无
[CmdletBinding()]
param(
  [string]$Root,
  [switch]$Quiet
)
$ErrorActionPreference = 'Stop'
$CHECK_VERSION = '2026-10-13.1'
$script:nPass = 0; $script:nWarn = 0; $script:nFail = 0; $script:nCheck = 0; $script:nSkip = 0; $script:out = @()
# 编号模式（共享）：本体系（SYS-CODE）任务编号 = 新前缀 T-SC-xxx 或存量 T0xx。
# 左边界 (?<![A-Za-z0-9])：编号**前**不得为字母/数字，否则会命中其它词的后缀子串（如 "SECRET123" 里的 "T123"）造成误报。
# 有意**不**匹配他方空间（T-META- / T-PROD- / T-DIFY-），否则 changelog 引用他体系任务（如 T-META-001）会被误判为"未登记本体系 backlog"。
# 新增本体系前缀时只改这一处（例：'(?<![A-Za-z0-9])T(?:-SC|-XX)?-?\d{3,}'）。
$RX_TASKID = '(?<![A-Za-z0-9])T(?:-SC)?-?\d{3,}'
# R/B 编号模式（C16/C20 共用）：同样加左边界，并加右边界 (?![A-Za-z0-9])——
# 十六进制哈希/标识中常出现形如 "3AB531CC" 的子串（含 "B531"），无边界时会被误判为悬空缺陷编号（.2 修复，与 .4 的 T 左边界同源问题）。
$RX_RBID  = '(?<![A-Za-z0-9])[RB]\d{3}(?![A-Za-z0-9])'
$RX_BID_N = '(?<![A-Za-z0-9])B(\d{3})(?![A-Za-z0-9])'
function Add-Result([string]$level,[string]$name,[string]$msg){
  switch($level){ 'PASS'{$script:nPass++} 'WARN'{$script:nWarn++} 'FAIL'{$script:nFail++} }
  # 任何“跳过/豁免/无法判定”分支都必须显式输出（PASS 或 WARN）；此处统一计数，汇总打印，杜绝静默跳过
  if($msg -match '跳过|豁免|无法判定'){ $script:nSkip++ }
  if((-not $Quiet) -or $level -ne 'PASS'){ $script:out += ('[{0}] {1}: {2}' -f $level,$name,$msg) }
}
function Read-Utf8([string]$path){ [System.IO.File]::ReadAllText($path,[System.Text.Encoding]::UTF8) }
function Has-Bom([string]$path){ $b=[System.IO.File]::ReadAllBytes($path); ($b.Length -ge 3 -and $b[0] -eq 0xEF -and $b[1] -eq 0xBB -and $b[2] -eq 0xBF) }
# git 可执行文件解析（C18 / C23 共用）：① PATH；② 常见 Git for Windows 安装路径。找不到返回 $null。
function Resolve-GitExe {
  $gc = Get-Command git -ErrorAction SilentlyContinue
  if($gc){ return $gc.Source }
  $cands = @()
  if($env:ProgramFiles){ $cands += (Join-Path $env:ProgramFiles 'Git\cmd\git.exe') }
  if(${env:ProgramFiles(x86)}){ $cands += (Join-Path ${env:ProgramFiles(x86)} 'Git\cmd\git.exe') }
  if($env:LOCALAPPDATA){ $cands += (Join-Path $env:LOCALAPPDATA 'Programs\Git\cmd\git.exe') }
  foreach($c in $cands){ if(Test-Path $c){ return $c } }
  return $null
}
function Count-Fences([string]$text){
  $n = 0
  foreach($l in ($text -split "`r?`n")){ if($l.Trim() -match '^`{3,}'){ $n++ } }
  return $n
}
# 每个检查块独立计数 + try/catch 容错，单项异常不中断整个脚本
function Invoke-Check([scriptblock]$body){
  $script:nCheck++
  try { & $body } catch { Add-Result 'WARN' '检查异常' ($_.Exception.Message) }
}

# C13 判据：块内“已尝试但无效方案”字段下确有实质内容（“暂无/无”不算，避免字段标题本身被误匹配）
function Test-HasInvalidAttempt([string]$block){
  $m = [regex]::Match($block,'已尝试.{0,8}无效')
  if(-not $m.Success){ return $false }
  $rest = $block.Substring($m.Index)
  $fld = [regex]::Match($rest,'[\s\S]*?(?=\r?\n- \*\*|\z)').Value
  foreach($l in ($fld -split "`r?`n")){
    $t = $l.Trim().TrimStart('-').Trim()
    if($t -match '已尝试.{0,8}无效'){ continue }
    if($t -eq '' -or $t -eq '暂无' -or $t -eq '无'){ continue }
    return $true
  }
  return $false
}

# C22) 源码结构指纹：聚焦 src/（排除 vendor/_archive/_baseline 等），无 src 回退根级代码文件；纯文档/元项目返回 $null
function Get-StructureSig([string]$root){
  $src = Join-Path $root 'src'
  $files = @()
  if(Test-Path $src){
    $ex = '\\vendor\\','\\_archive\\','\\_baseline\\','\\dist\\','\\build\\','\\node_modules\\'
    $files = @(Get-ChildItem $src -Recurse -File -ErrorAction SilentlyContinue | Where-Object {
      $rel = $_.FullName.Substring($src.Length); $skip = $false
      foreach($e in $ex){ if($rel -match $e){ $skip = $true; break } }; -not $skip
    } | ForEach-Object { $_.FullName.Substring($src.Length+1) } | Sort-Object)
  } else {
    $files = @(Get-ChildItem $root -File -ErrorAction SilentlyContinue | Where-Object { $_.Extension -match '\.(html|js|css|ts|jsx|tsx)$' } | ForEach-Object { $_.Name } | Sort-Object)
  }
  if(-not $files.Count){ return $null }
  $md5 = [Security.Cryptography.MD5]::Create()
  return ([BitConverter]::ToString($md5.ComputeHash([Text.Encoding]::UTF8.GetBytes(($files -join "`n")))) -replace '-','')
}

# ---- 定位项目根（脚本默认位于 <root>/.vibe/tools/）----
if(-not $Root){
  $self = $PSCommandPath
  $up2  = Split-Path (Split-Path (Split-Path $self -Parent) -Parent) -Parent
  if(Test-Path (Join-Path $up2 '.vibe\00_PROJECT.md')){ $Root = $up2 }
  elseif(Test-Path (Join-Path (Get-Location).Path '.vibe\00_PROJECT.md')){ $Root = (Get-Location).Path }
}
$vibe = Join-Path $Root '.vibe'
if(-not (Test-Path (Join-Path $vibe '00_PROJECT.md'))){ Write-Output 'ERROR: 未找到 .vibe/00_PROJECT.md，请用 -Root 指定项目根。'; exit 2 }
$today = Get-Date -Format 'yyyy-MM-dd'
# C18) 改动探测：近 24h、仅"项目产出文件"。
# 判据（2026-10-12 修正）：有 git 时以 git 的"非忽略文件集"为准（ls-files -co --exclude-standard = 已跟踪 ∪ 未跟踪非忽略），
#   自动与 .gitignore 对齐——避免运行时时序/同步文件（如 config/*.json、service/*.log|pid）被误计为产出改动，且不硬编码项目目录；
#   无 git / git 不可解析时回退目录扫描（基础排除 .vibe / .workbuddy / .git / node_modules）。
$now = Get-Date
$changedRecent = @()
$gitBin = Resolve-GitExe
if($gitBin -and (Test-Path (Join-Path $Root '.git'))){
  $c18Mode = 'git 非忽略文件集'
  $prevEnc = [Console]::OutputEncoding
  try { [Console]::OutputEncoding = [System.Text.Encoding]::UTF8 } catch {}
  $listed = & $gitBin -c core.quotepath=false -C $Root ls-files -co --exclude-standard 2>$null
  try { [Console]::OutputEncoding = $prevEnc } catch {}
  foreach($rel in @($listed)){
    $r = ($rel -replace '/','\')
    if((-not $r) -or $r.StartsWith('.vibe\') -or $r.StartsWith('.workbuddy\')){ continue }
    $fi = Get-Item (Join-Path $Root $r) -ErrorAction SilentlyContinue
    if($fi -and $fi.LastWriteTime -gt $now.AddHours(-24)){ $changedRecent += $fi }
  }
} else {
  $c18Mode = '目录扫描（无 git）'
  $changedRecent = @(Get-ChildItem $Root -Recurse -File -ErrorAction SilentlyContinue | Where-Object {
    (-not $_.FullName.StartsWith($vibe)) -and
    $_.FullName -notmatch '\\\.git\\' -and $_.FullName -notmatch '\\node_modules\\' -and
    $_.FullName -notmatch '\\\.workbuddy\\' -and
    $_.LastWriteTime -gt $now.AddHours(-24)
  })
}
# 近24h最后一次“产出改动”的日期；判据改为与留痕日期比较（修复跨零点：昨晚完成并留痕、今天跑 不应误报）
$lastWorkDate = $null
if($changedRecent.Count){ $lastWorkDate = ($changedRecent | Sort-Object LastWriteTime | Select-Object -Last 1).LastWriteTime.ToString('yyyy-MM-dd') }
$lastWorkDateTxt = if($lastWorkDate){ $lastWorkDate } else { '无' }
# 一次性安全读取所有体系文件（缺失返回空串，由 #1 判 FAIL）
function Safe-Read([string]$rel){ $p = Join-Path $vibe $rel; if(Test-Path $p){ Read-Utf8 $p } else { '' } }
$pj  = Safe-Read '00_PROJECT.md'
$cl  = Safe-Read '07_changelog.md'
$ct  = Safe-Read '03_tasks\current_task.md'
$bl  = Safe-Read '03_tasks\backlog.md'
$prd = Safe-Read '01_requirements\PRD.md'
$bug = Safe-Read '04_defects\bug_list.md'
$ds  = Safe-Read '04_defects\debug_sessions.md'
$acc = Safe-Read '01_requirements\acceptance.md'
$adr = Safe-Read '06_decisions\ADR.md'
$pm  = Safe-Read '05_memory\project_memory.md'
# 派生：changelog 最新日期 + 该日期全部条目聚合（C12/C14 锚点，避免"最新单条目"锚错）
$clDateM = [regex]::Match($cl,'## \[(\d{4}-\d{2}-\d{2})\]')
$clDate = if($clDateM.Success){ $clDateM.Groups[1].Value } else { $today }
$agg = ''
foreach($m in [regex]::Matches($cl,'(?ms)^## \['+[regex]::Escape($clDate)+'\].*?(?=^## \[|\z)')){ $agg += $m.Value }
$aggT = @([regex]::Matches($agg,$RX_TASKID) | ForEach-Object { $_.Value } | Sort-Object -Unique)

# 1) 必需文件完整性
Invoke-Check {
  $required = @(
    '00_PROJECT.md','07_changelog.md',
    '01_requirements\PRD.md','01_requirements\acceptance.md',
    '02_architecture\system_design.md','02_architecture\tech-stack.md',
    '03_tasks\backlog.md','03_tasks\current_task.md',
    '04_defects\bug_list.md','04_defects\debug_sessions.md',
    '05_memory\project_memory.md','05_memory\user_memory.md',
    '06_decisions\ADR.md','08_prompts\snippets.md','08_prompts\system-prompt.md'
  )
  $missing = @($required | Where-Object { -not (Test-Path (Join-Path $vibe $_)) })
  if($missing.Count -eq 0){ Add-Result 'PASS' '文件完整性' '15 个必需文件齐全' } else { Add-Result 'FAIL' '文件完整性' ('缺失: '+($missing -join ', ')) }
}

# 2) .vibe 下所有 .md 真正围栏行配平
Invoke-Check {
  $fenceBad = @()
  Get-ChildItem $vibe -Recurse -Filter *.md | ForEach-Object {
    $n = Count-Fences (Read-Utf8 $_.FullName)
    if($n % 2 -ne 0){ $fenceBad += ($_.Name + '=' + $n) }
  }
  if($fenceBad.Count -eq 0){ Add-Result 'PASS' '代码围栏' '.vibe 下 .md 围栏行全部配平' } else { Add-Result 'FAIL' '代码围栏' ('未配平: '+($fenceBad -join ', ')) }
}

# 3) changelog 最新条目；近24h有改动则应=今天
Invoke-Check {
  if($clDateM.Success){ Add-Result 'PASS' '变更日志' ('最新条目: '+$clDate) } else { Add-Result 'FAIL' '变更日志' '未找到 ## [日期] 条目' }
  if($lastWorkDate -and $lastWorkDate -gt $clDate){ Add-Result 'WARN' '变更日志' "近24h最后产出改动在 $lastWorkDate，晚于 changelog 最新 $clDate；改动后未补登变更" }
}

# 4) 00_PROJECT 最后更新日期 与 changelog 一致
Invoke-Check {
  $pmM = [regex]::Match($pj,'最后更新[*]*[：:]\s*(\d{4}-\d{2}-\d{2})')
  if(-not $pmM.Success){ Add-Result 'WARN' '项目入口' '未找到“最后更新”日期' }
  elseif($pmM.Groups[1].Value -eq $clDate){ Add-Result 'PASS' '项目入口' ("最后更新 $($pmM.Groups[1].Value) 与 changelog 一致") }
  else{ Add-Result 'WARN' '项目入口' "00_PROJECT 最后更新 $($pmM.Groups[1].Value) ≠ changelog $clDate" }
}

# 5) current_task 状态
Invoke-Check {
  if($ct -match '无进行中任务'){ Add-Result 'PASS' '当前任务' '空闲态（无进行中任务）' }
  elseif(($ct -notmatch '待执行|进行中') -and ($ct -match '(?m)^- \[x\]')){ Add-Result 'WARN' '当前任务' '含已勾选完成项但无待执行/进行中标记，疑似残留已完成任务' }
  else{ Add-Result 'PASS' '当前任务' '存在进行中任务（结构正常，进度请人工核对）' }
}

# 6) backlog 分区 + 待办区不应有完成日期
Invoke-Check {
  if(($bl -match '## 待办') -and ($bl -match '## 已完成')){ Add-Result 'PASS' '任务看板' '待办/已完成分区存在' } else { Add-Result 'FAIL' '任务看板' 'backlog 缺少“待办/已完成”分区' }
  $idxTodo = $bl.IndexOf('## 待办'); $idxDone = $bl.IndexOf('## 已完成')
  if($idxTodo -ge 0 -and $idxDone -gt $idxTodo){
    $todoSec = $bl.Substring($idxTodo,$idxDone-$idxTodo)
    if($todoSec -match '\| 20\d\d-\d\d-\d\d \|'){ Add-Result 'WARN' '任务看板' '待办区出现完成日期（完成项应移入已完成区）' }
  }
}

# 7) PRD 编号连续
Invoke-Check {
  $rNums = @([regex]::Matches($prd,'(?m)^\| R(\d{3}) \|') | ForEach-Object { [int]$_.Groups[1].Value } | Sort-Object -Unique)
  $gaps = @(); if($rNums.Count -gt 0){ $mx=($rNums|Measure-Object -Maximum).Maximum; for($i=1;$i -le $mx;$i++){ if($rNums -notcontains $i){ $gaps += ('R{0:D3}' -f $i) } } }
  if($gaps.Count -eq 0){ Add-Result 'PASS' '需求编号' ("$($rNums.Count) 条需求编号连续") } else { Add-Result 'WARN' '需求编号' ('可能跳号: '+($gaps -join ', ')) }
}

# 8) bug_list 登记缺陷概览（保留原输出）
Invoke-Check {
  $bIds = @([regex]::Matches($bug,'B\d{3}') | ForEach-Object { $_.Value } | Sort-Object -Unique)
  Add-Result 'PASS' '缺陷台账' ('登记缺陷: '+($bIds -join ', '))
}

# 9) acceptance 最新测试记录；近24h有功能/Bug改动则应=今天
Invoke-Check {
  $aDates = @([regex]::Matches($acc,'\| (20\d\d-\d\d-\d\d) \|') | ForEach-Object { $_.Groups[1].Value } | Sort-Object -Unique)
  $accLast = if($aDates.Count){ $aDates | Select-Object -Last 1 } else { $null }
  if($accLast){ Add-Result 'PASS' '验收记录' ('最新测试记录: '+$accLast) } else { Add-Result 'WARN' '验收记录' '未找到带日期的测试记录' }
  if($lastWorkDate -and $lastWorkDate -gt $accLast){ Add-Result 'WARN' '验收记录' "近24h最后代码/产出改动在 $lastWorkDate，晚于 acceptance 最新 $accLast；完成功能/修 Bug 需补测试记录" }
}

# 10) BOM 分布（信息性，不阻断）
Invoke-Check {
  $bomFiles = @(Get-ChildItem $vibe -Recurse -Filter *.md | Where-Object { Has-Bom $_.FullName } | ForEach-Object { $_.Name })
  Add-Result 'PASS' '编码BOM' ("带 BOM 的 .md 共 $($bomFiles.Count) 个（仅信息提示，不阻断）")
}

# C18) 改动探测可见性（显式打印，避免静默跳过）
Invoke-Check { Add-Result 'PASS' '改动探测' ("近 24h 内 $($changedRecent.Count) 个产出文件改动（判据：$c18Mode；已排除 .vibe/.workbuddy；最后改动 $lastWorkDateTxt，与留痕日期比较决定是否提示）") }

# C11【FAIL】任务登记闭环：00_PROJECT/current_task/changelog 引用的本体系 T 必须在 backlog 有登记（编号模式含 T-SC-/存量 T0xx）
Invoke-Check {
  $mentioned = @([regex]::Matches(($pj+"`n"+$ct+"`n"+$cl),$RX_TASKID) | ForEach-Object { $_.Value } | Sort-Object -Unique)
  $blT = @([regex]::Matches($bl,$RX_TASKID) | ForEach-Object { $_.Value } | Sort-Object -Unique)
  $missing = @($mentioned | Where-Object { $blT -notcontains $_ })
  if($missing.Count){ Add-Result 'FAIL' '任务登记' ('引用的 T 尚未登记 backlog: '+($missing -join ', ')) }
  else { Add-Result 'PASS' '任务登记' "$($mentioned.Count) 个被引用 T 均已登记 backlog" }
}

# C12【WARN】复杂任务归档 docs/（锚最新日期全部聚合；引用 tests/*.js 触发；豁免"简单任务，免归档"）
Invoke-Check {
  if($agg -match 'tests/[\w-]+\.js'){
    if($agg -match '简单任务[，,]免归档'){ Add-Result 'PASS' '任务归档' '聚合条目已注明“简单任务，免归档”' }
    else {
      $docsDir = Join-Path $Root 'docs'; $archived = $false
      if(Test-Path $docsDir){
        foreach($t in $aggT){ if(@(Get-ChildItem $docsDir -File -Recurse -ErrorAction SilentlyContinue | Where-Object { $_.Name -like "*$t*" }).Count){ $archived = $true } }
        if(-not $archived){
          $d = [datetime]::ParseExact($clDate,'yyyy-MM-dd',$null)
          # 兜底：当天的报告/归档/复盘类 md（归档文件名不含 T 编号时）；普通“说明/讨论”文档不算任务归档
          # -Recurse：2026-10-10 起 docs/已闭环/ 为归档子目录（git mv 归档件均落此），只查根层会误判"无归档"（2026-10-13.1，消费副本 T057 实证）
          if(@(Get-ChildItem $docsDir -File -Recurse -Filter *.md -ErrorAction SilentlyContinue | Where-Object { $_.LastWriteTime.Date -eq $d.Date -and $_.Name -match '报告|归档|复盘' }).Count){ $archived = $true }
        }
      }
      if($archived){ Add-Result 'PASS' '任务归档' 'docs/ 已存在对应归档' }
      else { Add-Result 'WARN' '任务归档' '最新日期条目引用 tests/（疑似复杂任务），docs/ 无对应归档；简单任务请在 changelog 注明「简单任务，免归档」' }
    }
  } else { Add-Result 'PASS' '任务归档' '最新日期条目未引用测试用例，无需归档（简单任务）' }
}

# C13【WARN】调试留痕：bug_list 详情含"已尝试但无效"的 B，须出现在 debug_sessions（对齐 ADR-003）
Invoke-Check {
  $need = @()
  foreach($b in [regex]::Matches($bug,'(?ms)^### (B\d{3}).*?(?=^### B\d{3}|\z)')){
    if(Test-HasInvalidAttempt $b.Value){ $need += $b.Groups[1].Value }
  }
  $need = @($need | Sort-Object -Unique)
  if($bug -match '无需调试留痕'){ Add-Result 'PASS' '调试留痕' '已声明“无需调试留痕”' }
  elseif($need.Count -eq 0){ Add-Result 'PASS' '调试留痕' '无含“已尝试但无效方案”的缺陷，无需记录' }
  else {
    $missing = @($need | Where-Object { $ds -notmatch [regex]::Escape($_) })
    if($missing.Count){ Add-Result 'WARN' '调试留痕' ('B 含“已尝试但无效方案”，debug_sessions 未记录: '+($missing -join ', ')) }
    else { Add-Result 'PASS' '调试留痕' "$($need.Count) 个需留痕缺陷均已记录" }
  }
}

# C14【WARN】约定沉淀：聚合条目显式声称"铁律"才触发，project_memory 须含工具版本/任务/日期小节
Invoke-Check {
  if($agg -match '铁律'){
    if($agg -match '无需沉淀'){ Add-Result 'PASS' '约定沉淀' '已声明“无需沉淀”' }
    else {
      $ok = $false
      $verM = [regex]::Match($pj,'工具版本[*]*[：:]\s*(v[\d.]+)')
      if($verM.Success -and $pm.Contains($verM.Groups[1].Value)){ $ok = $true }
      foreach($t in $aggT){ if($pm -match [regex]::Escape($t)){ $ok = $true } }
      if($pm -match [regex]::Escape($clDate)){ $ok = $true }
      if($ok){ Add-Result 'PASS' '约定沉淀' 'project_memory 已同步对应版本/任务小节' }
      else { Add-Result 'WARN' '约定沉淀' '条目声称产出“铁律”，project_memory 未同步对应版本小节；如无需沉淀请注明「无需沉淀」' }
    }
  } else { Add-Result 'PASS' '约定沉淀' '最新日期条目未声称“铁律”，无需沉淀' }
}

# C15【WARN】缺陷配套（只查孤儿详情：有 ### B 详情但无表行）
Invoke-Check {
  $detailB = @([regex]::Matches($bug,'(?m)^### (B\d{3})') | ForEach-Object { $_.Groups[1].Value } | Sort-Object -Unique)
  $tableB  = @([regex]::Matches($bug,'(?m)^\|\s*(B\d{3})\s*\|') | ForEach-Object { $_.Groups[1].Value } | Sort-Object -Unique)
  $orphan = @($detailB | Where-Object { $tableB -notcontains $_ })
  if($orphan.Count){ Add-Result 'WARN' '缺陷配套' ('孤儿详情（无表行）: '+($orphan -join ', ')) }
  else { Add-Result 'PASS' '缺陷配套' '所有 B 详情均有对应表行' }
}

# C16【WARN】缺陷编号连续
Invoke-Check {
  $bn = @([regex]::Matches($bug,$RX_BID_N) | ForEach-Object { [int]$_.Groups[1].Value } | Sort-Object -Unique)
  $bgap = @(); if($bn.Count){ $mx=($bn|Measure-Object -Maximum).Maximum; for($i=1;$i -le $mx;$i++){ if($bn -notcontains $i){ $bgap += ('B{0:D3}' -f $i) } } }
  if($bgap.Count){ Add-Result 'WARN' '缺陷编号' ('可能跳号: '+($bgap -join ', ')) }
  else { Add-Result 'PASS' '缺陷编号' "$($bn.Count) 个 B 编号连续" }
}

# C17【FAIL】版本号一致性（容忍 Markdown 装饰；无法判定的分支显式 WARN，不静默 PASS）
Invoke-Check {
  # 容忍 **工具版本**：/ - **工具版本** : / `工具版本` 等加粗、反引号、列表符号与空格
  $declM = [regex]::Match($pj,'工具版本[\s*_`]*[：:][\s*_`]*v([\d.]+)')
  if(-not $declM.Success){ Add-Result 'WARN' '版本一致' '00_PROJECT 未声明「工具版本」字段，无法执行版本一致性比对（跳过；非工具型项目可忽略，工具型项目请补声明）' }
  else {
    $mainEntry = Join-Path $Root 'src\md-preview.html'
    if(-not (Test-Path $mainEntry)){ Add-Result 'WARN' '版本一致' "已声明工具版本 v$($declM.Groups[1].Value)，但未发现约定主入口 src/md-preview.html，无法比对（跳过）" }
    else {
      $meM = [regex]::Match((Read-Utf8 $mainEntry),'v([\d.]+)\s+loaded')
      if(-not $meM.Success){ Add-Result 'WARN' '版本一致' '主入口未找到“vX loaded”版本标记（无法比对，跳过）' }
      elseif($meM.Groups[1].Value -eq $declM.Groups[1].Value){ Add-Result 'PASS' '版本一致' "00_PROJECT 与主入口均为 v$($meM.Groups[1].Value)" }
      else { Add-Result 'FAIL' '版本一致' "00_PROJECT 声明 v$($declM.Groups[1].Value)，主入口为 v$($meM.Groups[1].Value)" }
    }
  }
}

# C19【WARN】跨文档引用一致性（R/B/T 引用源 vs 定义源；豁免仅限 backlog「待补录/待确认」且必须显式 WARN 计数，不静默）
Invoke-Check {
  $rDef = @([regex]::Matches($prd,'(?m)^\|\s*R(\d{3})\s*\|') | ForEach-Object { 'R'+$_.Groups[1].Value } | Sort-Object -Unique)
  $bDef = @([regex]::Matches($bug,$RX_RBID) | ForEach-Object { $_.Value } | Where-Object { $_[0] -eq 'B' } | Sort-Object -Unique)
  $tDef = @([regex]::Matches($bl,$RX_TASKID) | ForEach-Object { $_.Value } | Sort-Object -Unique)   # 本体系号段（T-SC-/存量 T0xx）定义源 = backlog
  $refDocs = [ordered]@{ 'acceptance.md'=$acc; 'changelog.md'=$cl; 'backlog.md'=$bl; 'ADR.md'=$adr; 'debug_sessions.md'=$ds }
  # 收集显式声明“作废/不回填”的编号：编号作废后永不回填，但 changelog 历史条目仍会引用它
  $voided = @{}
  foreach($k in $refDocs.Keys){
    foreach($l in ($refDocs[$k] -split "`r?`n")){
      if($l -match '作废|不回填'){
        foreach($vv in [regex]::Matches($l,$RX_RBID)){ $voided[$vv.Value] = $true }
      }
    }
  }
  $dangling = @(); $waived = @()
  foreach($k in $refDocs.Keys){
    foreach($l in ($refDocs[$k] -split "`r?`n")){
      $ids = @()
      $ids += [regex]::Matches($l,$RX_RBID) | ForEach-Object { $_.Value }
      $ids += [regex]::Matches($l,$RX_TASKID) | ForEach-Object { $_.Value }
      foreach($id in @($ids | Sort-Object -Unique)){
        $isDef = if($id[0] -eq 'R'){ $rDef -contains $id } elseif($id[0] -eq 'B'){ $bDef -contains $id } else { $tDef -contains $id }
        if($isDef -or $voided.Contains($id)){ continue }
        # 未定义且未作废：**仅 backlog.md（规划区）** 的「待补录/待确认」视为规划期豁免（且仍显式报出、计数）；
        # acceptance/changelog/ADR/debug_sessions 属记录区——写了编号就必须存在，一律按悬空处理（不豁免）。
        if(($k -eq 'backlog.md') -and ($l -match '待补录|待确认')){
          $e = "$k -> $id"; if($waived -notcontains $e){ $waived += $e }
        } else {
          $e = "$k -> $id"; if($dangling -notcontains $e){ $dangling += $e }
        }
      }
    }
  }
  $parts = @()
  if($dangling.Count){ $parts += ('悬空编号（引用了但未定义）: '+($dangling -join '; ')) }
  if($waived.Count){ $parts += ('待补录豁免 '+$waived.Count+' 项（仅 backlog 允许「待补录/待确认」，须尽快补录）: '+($waived -join '; ')) }
  if($parts.Count){ Add-Result 'WARN' '引用一致' ($parts -join ' ｜ ') }
  else { Add-Result 'PASS' '引用一致' '跨文档 R/B/T 引用均有定义（或已声明作废）' }
}

# C22【WARN】架构文档新鲜度：源码结构指纹须已登记在 02_architecture（防"结构变了、架构文档漏更"，本次 v15.0 即如此）
Invoke-Check {
  $curSig = Get-StructureSig $Root
  if(-not $curSig){ Add-Result 'PASS' '结构指纹' '未发现 src/ 或根级源码文件（非应用型项目），跳过' }
  else {
    $sd2 = Safe-Read '02_architecture\system_design.md'
    $ts2 = Safe-Read '02_architecture\tech-stack.md'
    $decl = @([regex]::Matches(($sd2+"`n"+$ts2),'structure-sig:\s*([0-9A-Fa-f]{8,})') | ForEach-Object { $_.Groups[1].Value.ToUpper() } | Sort-Object -Unique)
    $cur12 = $curSig.Substring(0,12)
    if($decl -contains $cur12){ Add-Result 'PASS' '结构指纹' "架构文档已反映当前源码结构（$cur12）" }
    else {
      $declTxt = if($decl.Count){ ($decl -join ',') } else { '未记录' }
      Add-Result 'WARN' '结构指纹' "源码结构已变化（当前 $cur12，文档 $declTxt）：请更新 02_architecture 并在任一架构文档写入 <!-- structure-sig: $cur12 -->；确属免架构更新也请刷新该标记确认"
    }
  }
}

# C23【WARN】收尾时工作区应干净（仅当项目根存在 .git/ 时启用；git 不可解析→显式 WARN，不静默）——git 引入后的自然配套，提醒"把改动交上去"
Invoke-Check {
  $gitDir = Join-Path $Root '.git'
  if(-not (Test-Path $gitDir)){ Add-Result 'PASS' '工作区' '未启用版本控制（无 .git/），跳过' }
  else {
    # 解析 git（与 C18 共用 Resolve-GitExe）
    $gitExe = Resolve-GitExe
    if(-not $gitExe){ Add-Result 'WARN' '工作区' '存在 .git/ 但未找到 git 命令（PATH 与常见安装路径均无）→ 工作区检查跳过（未执行）；请将 git 加入 PATH 或让 git 可被解析' }
    elseif($agg -match '改动有意不提交'){ Add-Result 'PASS' '工作区' '已声明“改动有意不提交”，跳过' }
    else {
      $porcelain = & $gitExe -C $Root status --porcelain 2>$null
      $lines = @($porcelain | Where-Object { $_ -ne '' })
      if($lines.Count -gt 0){ Add-Result 'WARN' '工作区' ("存在未提交改动 $($lines.Count) 项；若本次任务已完成，请提交（撤销请用 git revert / git stash，禁用 reset --hard / clean -fd）") }
      else { Add-Result 'PASS' '工作区' '工作区干净（已全部提交）' }
    }
  }
}

# C24【WARN】编码完整性：.vibe 下 .md 不应含 NUL 字节（二进制污染会致 Read/正则静默失效，既有检查不覆盖——
# 实例 vibe_coding_tool 的 bug_list.md 曾因 2 个 NUL 字节被判定为二进制而静默逃过门禁）
Invoke-Check {
  $polluted = @()
  Get-ChildItem $vibe -Recurse -Filter *.md | ForEach-Object {
    $bytes = [System.IO.File]::ReadAllBytes($_.FullName)
    if($bytes -contains 0){ $polluted += $_.Name }
  }
  if($polluted.Count -eq 0){ Add-Result 'PASS' '编码完整' '.vibe 下 .md 无 NUL 字节（无二进制污染）' }
  else { Add-Result 'WARN' '编码完整' ('含 NUL 字节（二进制污染）: '+($polluted -join ', ')+'；请修复以免工具/正则静默失效') }
}

# ---- 输出与退出码 ----
$projectName = ([regex]::Match($pj,'# 项目名称[：:]\s*(.+)')).Groups[1].Value.Trim()
Write-Output ('Vibe 收尾自检 - ' + $projectName + ' (' + $today + ')')
Write-Output ('项目根: ' + $Root)
Write-Output ('门禁版本: ' + $CHECK_VERSION + ' / 本次执行检查 ' + $script:nCheck + ' 项')
Write-Output ('跳过/豁免/无法判定 提示: ' + $script:nSkip + ' 项（均已显式输出，禁止静默 PASS）')
Write-Output ''
$script:out | ForEach-Object { Write-Output $_ }
Write-Output ''
Write-Output ('==== 汇总: {0} PASS / {1} WARN / {2} FAIL ====' -f $script:nPass,$script:nWarn,$script:nFail)
if($script:nFail -gt 0){ Write-Output '结果: 未通过 —— 请先处理 FAIL，再宣布任务完成。'; exit 1 }
else{ Write-Output '结果: 通过 —— WARN 请按提示判断是否需要处理。'; exit 0 }