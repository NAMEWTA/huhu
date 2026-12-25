# Dedicated private job-scoped Windows A04 test guard. No elevation or global process operations.
$ErrorActionPreference = 'Stop'
$receiptPath = $null
function StorageReceipt([string]$outcome,[int]$code,[Nullable[int]]$rootCode,[bool]$drained) {
  if (!$receiptPath) { return }
  $value = [ordered]@{ protocol=1; platform='win32'; outcome=$outcome; exitCode=$code; rootExitCode=$rootCode; drained=$drained }
  $stream = [System.IO.FileStream]::new($receiptPath,[System.IO.FileMode]::CreateNew,[System.IO.FileAccess]::Write,[System.IO.FileShare]::None)
  try {
    $writer = [System.IO.StreamWriter]::new($stream,[System.Text.UTF8Encoding]::new($false))
    try { $writer.WriteLine(($value | ConvertTo-Json -Compress)) } finally { $writer.Dispose() }
  } finally { $stream.Dispose() }
}
try {
  if ($env:GITHUB_ACTIONS -cne 'true' -or $env:GITHUB_REPOSITORY -ine 'NAMEWTA/huhu' -or $env:GITHUB_EVENT_NAME -cne 'push' -or $env:GITHUB_REF -cne 'refs/heads/qa/workbench-delivery-a04-mail-native-composition-20261226' -or $env:RUNNER_ENVIRONMENT -cne 'github-hosted' -or $env:RUNNER_OS -cne 'Windows' -or $env:RUNNER_ARCH -cne 'X64' -or $env:HUHU_ADMISSION_RUNNER_LABEL -cne 'windows-2022') { throw 'unexpected hosted A04 guard context' }
  if ($env:GITHUB_RUN_ID -notmatch '^\d+$' -or $env:GITHUB_RUN_ATTEMPT -notmatch '^\d+$') { throw 'invalid run identity' }
  $qa = (Resolve-Path -LiteralPath $env:GITHUB_WORKSPACE).Path
  $runner = (Resolve-Path -LiteralPath $env:RUNNER_TEMP).Path
  $root = Join-Path $runner ('huhu-a04-native-cache-' + $env:GITHUB_RUN_ID + '-' + $env:GITHUB_RUN_ATTEMPT)
  $product = Join-Path $root 'product'
  $store = Join-Path $root 'pnpm-store'
  if ($env:HUHU_QA_REPORT_DIR -ine $root -or $env:HUHU_QA_PRODUCT_DIR -ine $product -or $env:npm_config_store_dir -ine $store) { throw 'invalid private run paths' }
  if (Test-Path Env:ELECTRON_RENDERER_URL) { throw 'unexpected development renderer' }
  $scratch = Join-Path $root 'scratch'
  $public = Join-Path $root 'public'
  if ($env:HUHU_QA_SCRATCH_DIR -ine $scratch -or $env:HUHU_QA_PUBLIC_DIR -ine $public -or $env:TMPDIR -ine $scratch -or $env:TMP -ine $scratch -or $env:TEMP -ine $scratch) { throw 'invalid private A04 directories' }
  foreach ($dir in @($qa,$root,$scratch,$public,$store)) {
    $actual = Get-Item -LiteralPath $dir
    if (!$actual.PSIsContainer -or ($actual.Attributes -band [System.IO.FileAttributes]::ReparsePoint)) { throw 'invalid private A04 directory identity' }
  }
  $scopePath = Join-Path $qa '.github/scripts/workbench-a04-scope.json'
  $scopeItem = Get-Item -LiteralPath $scopePath
  if (($scopeItem.Attributes -band [System.IO.FileAttributes]::ReparsePoint) -or (Get-FileHash -LiteralPath $scopePath -Algorithm SHA256).Hash.ToLowerInvariant() -cne 'b57f348e3ed942d66918eafa504bf22c41af66d70dab7e1039f805ac6f40449d') { throw 'invalid scope object' }
  $scope = Get-Content -LiteralPath $scopePath -Raw -Encoding utf8 | ConvertFrom-Json
  if ($scope.status -cne 'BOUND-REVIEWED' -or $scope.qualityInventoryReviewed -ne $true -or $scope.productSource -cne 'becd74889d982b352d3683c7f5b945daa61f6c99' -or $env:HUHU_QA_CASE_SHA -cne $scope.productSource) { throw 'unverified frozen source' }
  $stage = $env:HUHU_QA_COMMAND_STAGE
  if (!$stage -or $stage -cnotmatch '^[a-z-]+$') { throw 'invalid stage key' }
  $candidateReceipt = Join-Path $root ($stage + '-supervisor.json')
  $stop = Join-Path $root ($stage + '.stop')
  if ($env:HUHU_QA_SUPERVISOR_FILE -ine $candidateReceipt -or $env:HUHU_QA_STOP_FILE -ine $stop -or (Test-Path -LiteralPath $candidateReceipt) -or (Test-Path -LiteralPath $stop)) { throw 'invalid or stale private receipt/stop' }
  $wrapper = (Join-Path $qa '.github/scripts/workbench-a04-run.mjs').Replace('\','/')
  $storeArg = '--store-dir=' + $store.Replace('\','/')
  $cwd = (Get-Location).Path
  $tokens = $null
  switch -CaseSensitive ($stage) {
    'create-product' {
      if ($cwd -ine $qa -or (Test-Path -LiteralPath $product)) { throw 'unexpected product creation context' }
      $tokens = @('git','worktree','add','--detach',$product.Replace('\','/'),$scope.productSource)
    }
    'pnpm-version' { $tokens = @('pnpm','--version') }
    'pnpm-store' { $tokens = @('pnpm','store','path',$storeArg) }
    'frozen-install' { $tokens = @('pnpm','install','--frozen-lockfile',$storeArg) }
    'vitest-version' { $tokens = @('node',$wrapper,'--version') }
    'product-build' { $tokens = @('pnpm','build') }
    'web-build' { $tokens = @('pnpm','--filter','@huhu/web','run','build') }
    'chromium' { $tokens = @('node',$wrapper,'--chromium') }
    default {
      $quality = @($scope.qualityCommands | Where-Object { $_.name -ceq $stage })
      if ($quality.Count -eq 1) {
        $tokens = @($quality[0].args)
      } else {
      $eligibleGroups = @($scope.groups.PSObject.Properties | Where-Object {
        $prefix = if ($_.Value.kind -ceq 'vitest') { 'unit-' } else { 'browser-' }
        ($prefix + $_.Name) -ceq $stage -and $_.Value.hosts -ccontains 'win32'
      })
      if ($eligibleGroups.Count -ne 1) { throw 'unknown fixed A04 cohort' }
      foreach ($suffix in @('.json','-collection.json','-vitest-receipt.json','-cases.json')) {
        if (Test-Path -LiteralPath (Join-Path $root ($stage + $suffix))) { throw 'stale private A04 output' }
      }
      if ($env:HUHU_QA_CASE_STAGE -cne $stage) { throw 'unexpected fixed A04 stage' }
      $tokens = @('node',$wrapper,'--run',$eligibleGroups[0].Name)
      }
    }
  }
  if ($stage -cne 'create-product' -and $cwd -ine $product) { throw 'unexpected product CWD' }
  if (!$tokens -or @($tokens | Where-Object { $_ -cnotmatch '^[A-Za-z0-9_./:,@=+-]+$' -and !($stage -ceq 'vendor-types' -and $_ -ceq './vendor/*') }).Count -ne 0 -or ($tokens -join ' ') -cne $env:HUHU_QA_FIXED_COMMAND) { throw 'unexpected command ownership' }
  $receiptPath = $candidateReceipt
Add-Type -TypeDefinition @'
using System;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.ComponentModel;
using System.Threading;
public static class HuhuOwnedCommand {
  [StructLayout(LayoutKind.Sequential)]
  struct Basic {
    public long ProcessTime, JobTime;
    public uint Flags;
    public UIntPtr MinWorking, MaxWorking;
    public uint ActiveLimit;
    public UIntPtr Affinity;
    public uint Priority, Scheduling;
  }
  [StructLayout(LayoutKind.Sequential)]
  struct IO { public ulong Reads,Writes,Other,ReadBytes,WriteBytes,OtherBytes; }
  [StructLayout(LayoutKind.Sequential)]
  struct Extended {
    public Basic BasicLimitInformation;
    public IO IoInfo;
    public UIntPtr ProcessMemory, JobMemory, PeakProcess, PeakJob;
  }
  [StructLayout(LayoutKind.Sequential)]
  struct Accounting {
    public long User, Kernel, PeriodUser, PeriodKernel;
    public uint Faults, Total, Active, Terminated;
  }
  [StructLayout(LayoutKind.Sequential, CharSet=CharSet.Unicode)]
  struct Startup {
    public int Cb;
    public string Reserved, Desktop, Title;
    public int X,Y,XSize,YSize,XCount,YCount,Fill,Flags;
    public short Show, ReservedBytes;
    public IntPtr Reserved2, StdIn, StdOut, StdErr;
  }
  [StructLayout(LayoutKind.Sequential)]
  struct StartupEx { public Startup Info; public IntPtr Attributes; }
  [StructLayout(LayoutKind.Sequential)]
  struct ProcessInfo { public IntPtr Process, Thread; public uint Pid, Tid; }
  [DllImport("kernel32.dll", SetLastError=true, CharSet=CharSet.Unicode)] static extern IntPtr CreateJobObjectW(IntPtr a,string name);
  [DllImport("kernel32.dll", SetLastError=true)] static extern bool SetInformationJobObject(IntPtr j,int t,ref Extended x,uint n);
  [DllImport("kernel32.dll", SetLastError=true)] static extern bool QueryInformationJobObject(IntPtr j,int t,out Accounting x,uint n,IntPtr returned);
  [DllImport("kernel32.dll", SetLastError=true)] static extern bool TerminateJobObject(IntPtr j,uint code);
  [DllImport("kernel32.dll", SetLastError=true)] static extern bool InitializeProcThreadAttributeList(IntPtr list,int count,uint flags,ref IntPtr size);
  [DllImport("kernel32.dll", SetLastError=true)] static extern bool UpdateProcThreadAttribute(IntPtr list,uint flags,IntPtr attribute,IntPtr value,IntPtr size,IntPtr previous,IntPtr returned);
  [DllImport("kernel32.dll")] static extern void DeleteProcThreadAttributeList(IntPtr list);
  [DllImport("kernel32.dll", SetLastError=true,CharSet=CharSet.Unicode)] static extern bool CreateProcessW(string app,StringBuilder args,IntPtr processAttrs,IntPtr threadAttrs,bool inherit,uint flags,IntPtr env,string cwd,ref StartupEx startup,out ProcessInfo p);
  [DllImport("kernel32.dll", SetLastError=true)] static extern bool IsProcessInJob(IntPtr p,IntPtr j,out bool result);
  [DllImport("kernel32.dll", SetLastError=true)] static extern uint ResumeThread(IntPtr t);
  [DllImport("kernel32.dll", SetLastError=true)] static extern uint WaitForSingleObject(IntPtr h,uint milliseconds);
  [DllImport("kernel32.dll", SetLastError=true)] static extern bool GetExitCodeProcess(IntPtr h,out uint code);
  [DllImport("kernel32.dll", SetLastError=true)] static extern bool CloseHandle(IntPtr h);
  [DllImport("kernel32.dll")] static extern IntPtr GetStdHandle(int id);
  static void Check(bool ok,string operation) { if(!ok)throw new Win32Exception(Marshal.GetLastWin32Error(),operation); }
  static uint Count(IntPtr job) {
    Accounting a; Check(QueryInformationJobObject(job,1,out a,(uint)Marshal.SizeOf(typeof(Accounting)),IntPtr.Zero),"QueryInformationJobObject");
    return a.Active;
  }
  public static int Run(string app,string command,string cwd,string stopFile) {
    IntPtr job=CreateJobObjectW(IntPtr.Zero,null), attrs=IntPtr.Zero, handles=IntPtr.Zero;
    Check(job!=IntPtr.Zero,"CreateJobObject");
    bool initialized=false;
    ProcessInfo p=new ProcessInfo();
    try {
      // The private job handle itself is not inheritable. Descendants cannot break away.
      Extended limits=new Extended(); limits.BasicLimitInformation.Flags=0x2000;
      Check(SetInformationJobObject(job,9,ref limits,(uint)Marshal.SizeOf(typeof(Extended))),"KillOnJobClose");
      IntPtr size=IntPtr.Zero;
      InitializeProcThreadAttributeList(IntPtr.Zero,1,0,ref size);
      if(size==IntPtr.Zero)throw new InvalidOperationException("no attribute storage");
      attrs=Marshal.AllocHGlobal(size); handles=Marshal.AllocHGlobal(IntPtr.Size);
      Check(InitializeProcThreadAttributeList(attrs,1,0,ref size),"InitializeProcThreadAttributeList"); initialized=true;
      Marshal.WriteIntPtr(handles,job);
      // Job list is applied at process creation; no unsupervised child can run.
      // Microsoft UpdateProcThreadAttribute PROC_THREAD_ATTRIBUTE_JOB_LIST.
      Check(UpdateProcThreadAttribute(attrs,0,new IntPtr(0x0002000d),handles,new IntPtr(IntPtr.Size),IntPtr.Zero,IntPtr.Zero),"JOB_LIST");
      StartupEx start=new StartupEx();
      start.Info.Cb=Marshal.SizeOf(typeof(StartupEx)); start.Info.Flags=0x100;
      start.Info.StdIn=GetStdHandle(-10);start.Info.StdOut=GetStdHandle(-11);start.Info.StdErr=GetStdHandle(-12);
      start.Attributes=attrs;
      var args=new StringBuilder("\""+app+"\" /d /s /c \""+command+"\"");
      Check(CreateProcessW(app,args,IntPtr.Zero,IntPtr.Zero,true,0x00080000|0x00000400|0x4,IntPtr.Zero,cwd,ref start,out p),"CreateProcess in private job");
      bool associated; Check(IsProcessInJob(p.Process,job,out associated)&&associated,"verify child in job");
      if(File.Exists(stopFile)) { Check(TerminateJobObject(job,124),"stop before resume"); return 124; }
      Check(ResumeThread(p.Thread)!=0xffffffff,"ResumeThread");
      bool stopped=false;
      for(;;) {
        if(!stopped && File.Exists(stopFile)) { Check(TerminateJobObject(job,124),"stop owned tree"); stopped=true; }
        uint wait=WaitForSingleObject(p.Process,250);
        if(wait==0)break;
        if(wait!=258)throw new InvalidOperationException("owned process wait failed");
      }
      uint code; Check(GetExitCodeProcess(p.Process,out code),"GetExitCodeProcess");
      if(Count(job)!=0) {
        Check(TerminateJobObject(job,124),"drain remaining owned processes");
        for(int i=0;i<100&&Count(job)!=0;i++)Thread.Sleep(50);
        if(Count(job)!=0)throw new InvalidOperationException("owned job did not drain");
        if(!stopped)throw new InvalidOperationException("stage root exited with surviving owned descendants");
      }
      return stopped?124:unchecked((int)code);
    } finally {
      if(p.Thread!=IntPtr.Zero)CloseHandle(p.Thread);
      if(p.Process!=IntPtr.Zero)CloseHandle(p.Process);
      if(initialized)DeleteProcThreadAttributeList(attrs);
      if(attrs!=IntPtr.Zero)Marshal.FreeHGlobal(attrs);
      if(handles!=IntPtr.Zero)Marshal.FreeHGlobal(handles);
      CloseHandle(job);
    }
  }
}
'@
$rc = [HuhuOwnedCommand]::Run($env:ComSpec, ($tokens -join ' '), (Get-Location).Path, $stop)
if ($rc -eq 124) { StorageReceipt 'stop-requested' 124 $null $false }
else { StorageReceipt 'child-exit' $rc ([Nullable[int]]$rc) $true }
exit $rc
} catch {
  if ($receiptPath -and !(Test-Path -LiteralPath $receiptPath)) { try { StorageReceipt 'supervision-error' 125 $null $false } catch {} }
  [Console]::Error.WriteLine('Private Windows A04 Job supervision failed; no further stages are eligible.')
  exit 125
}
