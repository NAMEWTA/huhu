# Loaded once by process-tree-windows.ts. Only numeric control messages enter this process.
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'

function Select-SampleFamily($Table, $State, $RootNumber, $OwnerNumber, $Running) {
  $children = @{}
  $selected = @{}
  $queue = [Collections.Generic.Queue[object]]::new()
  $unresolved = 0
  $leader = $Table[$RootNumber]
  # The wrapper launches exactly one workload. Never bind an exited root or rebind its PID.
  if ($Running -and !$State.root -and $leader -and $leader.parent -eq $OwnerNumber -and $leader.start) {
    $State.root = $leader.id
  }
  foreach ($item in $Table.Values) {
    if ($item -eq $null) { continue }
    if (!$children.ContainsKey($item.parent)) { $children[$item.parent] = [Collections.Generic.List[object]]::new() }
    $children[$item.parent].Add($item)
    if (!$item.start) { continue }
    if ($item.number -eq $RootNumber) {
      if ($item.id -ne $State.root) { continue }
    } elseif (!$State.seen.ContainsKey($item.id)) { continue }
    $selected[$item.number] = $item
    $queue.Enqueue($item)
  }
  while ($queue.Count) {
    $parent = $queue.Dequeue()
    foreach ($child in $children[$parent.number]) {
      if ($child.number -eq $RootNumber -or $selected.ContainsKey($child.number)) { continue }
      if (!$child.start) { $unresolved++; continue }
      # A stale parent PID may now belong to a younger process.
      if ($child.start -lt $parent.start) { continue }
      $selected[$child.number] = $child
      $queue.Enqueue($child)
    }
  }
  foreach ($item in $selected.Values) { $State.seen[$item.id] = $true }
  if ($Running -and !$selected.ContainsKey($RootNumber)) { $unresolved++ }
  return @{ selected = $selected; unresolved = $unresolved }
}

function Read-SampleFamily($State, $RootNumber, $OwnerNumber, $Running) {
  $table = @{}
  # Keep the machine-wide snapshot local and transient. No command lines, paths or owners.
  $columns = 'ProcessId','ParentProcessId','CreationDate','Name','UserModeTime','KernelModeTime','WorkingSetSize',
             'HandleCount','ThreadCount','ReadTransferCount','WriteTransferCount','OtherTransferCount'
  $snapshot = Get-CimInstance -ClassName Win32_Process -Property $columns -OperationTimeoutSec 5
  if (!$snapshot) { throw 'snapshot' }
  foreach ($entry in $snapshot) {
    $number = [long]$entry.ProcessId
    $start = $null
    if ($entry.CreationDate) {
      try { $start = $entry.CreationDate.ToUniversalTime().ToFileTimeUtc() } catch { $start = $null }
    }
    if ($table.ContainsKey($number)) { $start = $null }
    $table[$number] = @{
      number = $number; parent = [long]$entry.ParentProcessId; start = $start
      id = "$number/$start"; entry = $entry
    }
  }
  $family = Select-SampleFamily $table $State $RootNumber $OwnerNumber $Running
  $selected = $family.selected
  $privateBytes = @{}
  # PrivatePageCount has no portable byte unit. Match .NET byte readings to CIM microseconds.
  if ($selected.Count) {
    try {
      foreach ($proc in [Diagnostics.Process]::GetProcesses()) {
        try {
          $member = $selected[[long]$proc.Id]
          if ($member -and [Math]::Abs($proc.StartTime.ToFileTimeUtc() - $member.start) -lt 10) {
            $privateBytes[$member.number] = $proc.PrivateMemorySize64
          }
        } catch { } finally { $proc.Dispose() }
      }
    } catch { }
  }
  $rows = @(foreach ($item in $selected.Values) {
    $entry = $item.entry
    $parent = $selected[$item.parent]
    $kind = switch -Regex ($entry.Name) {
      '^(electron|huhu)\.exe$' { 'desktop' }
      '^(chrome|chrome-headless-shell|headless_shell|chromium|firefox|msedge)\.exe$' { 'browser' }
      '^(hc|herdr-core|huhu-engine)\.exe$' { 'service' }
      default { $null }
    }
    @{
      id = $item.id
      parent = if ($parent -and $parent.start -le $item.start) { $parent.id } else { $null }
      kind = $kind
      user100ns = $entry.UserModeTime; kernel100ns = $entry.KernelModeTime
      workingSetBytes = $entry.WorkingSetSize; privateBytes = $privateBytes[$item.number]
      threads = $entry.ThreadCount; handles = $entry.HandleCount
      logicalReadBytes = $entry.ReadTransferCount; logicalWriteBytes = $entry.WriteTransferCount
      logicalOtherBytes = $entry.OtherTransferCount
    }
  })
  return @{ root = $State.root; unresolved = $family.unresolved; rows = $rows }
}

function Start-SampleReader {
  $state = @{ root = $null; seen = @{} }
  $null = Get-CimInstance -ClassName Win32_Process -Filter "ProcessId=$PID" -Property CreationDate -OperationTimeoutSec 5
  [Console]::WriteLine('ready')
  while ($null -ne ($line = [Console]::ReadLine())) {
    try {
      $fields = $line.Split(' ')
      $batch = Read-SampleFamily $state ([long]$fields[0]) ([long]$fields[1]) ($fields[2] -eq '1')
      [Console]::WriteLine((ConvertTo-Json -InputObject $batch -Compress -Depth 4))
    } catch {
      [Console]::WriteLine('null')
    }
  }
}
