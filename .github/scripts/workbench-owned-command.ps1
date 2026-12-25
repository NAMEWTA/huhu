# Private job-scoped command runner for the explicitly authorized hosted Windows QA job.
# No breakaway, elevation, credential access, other process termination or desktop switching.
$ErrorActionPreference = 'Stop'
try {
if ($env:GITHUB_EVENT_NAME -ne 'push' -or ($env:GITHUB_REF -cne 'refs/heads/qa/workbench-delivery-w12-platform-probes' -and $env:GITHUB_REF -cne 'refs/heads/qa/workbench-delivery-native-retest-20261225') -or $env:RUNNER_ENVIRONMENT -ne 'github-hosted' -or !$env:HUHU_QA_FIXED_COMMAND -or !$env:HUHU_QA_STOP_FILE) { throw 'unexpected hosted guard context' }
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
$rc = [HuhuOwnedCommand]::Run($env:ComSpec, $env:HUHU_QA_FIXED_COMMAND, (Get-Location).Path, $env:HUHU_QA_STOP_FILE)
exit $rc
} catch {
  [Console]::Error.WriteLine('Private Windows Job supervision failed; no further stages are eligible.')
  exit 125
}
