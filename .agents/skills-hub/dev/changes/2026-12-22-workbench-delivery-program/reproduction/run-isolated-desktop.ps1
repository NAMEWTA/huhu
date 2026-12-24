param(
  [Parameter(Mandatory)] [string] $FilePath,
  [Parameter(Mandatory)] [string] $Arguments,
  [string] $WorkingDirectory = (Get-Location).Path,
  [string] $StdOutLog = "",
  [string] $StdErrLog = "",
  [int] $TimeoutMs = 3600000
)
$ErrorActionPreference = 'Stop'

Add-Type -TypeDefinition @'
using System;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;

public static class IsolatedDesktopRunner {
  const uint GENERIC_ALL = 0x10000000;
  const uint STARTF_USESTDHANDLES = 0x00000100;
  const uint HANDLE_FLAG_INHERIT = 0x00000001;
  const uint CREATE_UNICODE_ENVIRONMENT = 0x00000400;
  const uint WAIT_TIMEOUT = 0x00000102;
  const uint CREATE_ALWAYS = 2;
  const uint GENERIC_WRITE = 0x40000000;
  const uint FILE_SHARE_READ = 0x00000001;
  const uint FILE_SHARE_WRITE = 0x00000002;
  const uint FILE_ATTRIBUTE_NORMAL = 0x00000080;

  [StructLayout(LayoutKind.Sequential)]
  struct SECURITY_ATTRIBUTES {
    public int nLength;
    public IntPtr lpSecurityDescriptor;
    public bool bInheritHandle;
  }

  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
  struct STARTUPINFO {
    public int cb;
    public string lpReserved;
    public string lpDesktop;
    public string lpTitle;
    public int dwX, dwY, dwXSize, dwYSize, dwXCountChars, dwYCountChars, dwFillAttribute, dwFlags;
    public short wShowWindow, cbReserved2;
    public IntPtr lpReserved2, hStdInput, hStdOutput, hStdError;
  }

  [StructLayout(LayoutKind.Sequential)]
  struct PROCESS_INFORMATION {
    public IntPtr hProcess;
    public IntPtr hThread;
    public int dwProcessId;
    public int dwThreadId;
  }

  [DllImport("user32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
  static extern IntPtr CreateDesktopW(string lpszDesktop, string lpszDevice, IntPtr pDevmode, uint dwFlags, uint dwDesiredAccess, IntPtr lpsa);

  [DllImport("user32.dll", SetLastError = true)]
  static extern bool CloseDesktop(IntPtr hDesktop);

  [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
  static extern IntPtr CreateFileW(string lpFileName, uint dwDesiredAccess, uint dwShareMode, ref SECURITY_ATTRIBUTES lpSecurityAttributes, uint dwCreationDisposition, uint dwFlagsAndAttributes, IntPtr hTemplateFile);

  [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
  static extern bool CreateProcessW(string lpApplicationName, StringBuilder lpCommandLine, IntPtr lpProcessAttributes, IntPtr lpThreadAttributes, bool bInheritHandles, uint dwCreationFlags, IntPtr lpEnvironment, string lpCurrentDirectory, ref STARTUPINFO lpStartupInfo, out PROCESS_INFORMATION lpProcessInformation);

  [DllImport("kernel32.dll", SetLastError = true)]
  static extern uint WaitForSingleObject(IntPtr hHandle, uint dwMilliseconds);

  [DllImport("kernel32.dll", SetLastError = true)]
  static extern bool GetExitCodeProcess(IntPtr hProcess, out uint lpExitCode);

  [DllImport("kernel32.dll", SetLastError = true)]
  static extern bool TerminateProcess(IntPtr hProcess, uint uExitCode);

  [DllImport("kernel32.dll", SetLastError = true)]
  static extern bool CloseHandle(IntPtr hObject);

  [DllImport("kernel32.dll", SetLastError = true)]
  static extern IntPtr GetStdHandle(int nStdHandle);

  public static int Run(string filePath, string arguments, string cwd, string outLog, string errLog, int timeoutMs) {
    string deskName = "HuhuIso_" + Guid.NewGuid().ToString("N").Substring(0, 12);
    IntPtr hDesk = CreateDesktopW(deskName, null, IntPtr.Zero, 0, GENERIC_ALL, IntPtr.Zero);
    if (hDesk == IntPtr.Zero) {
      throw new InvalidOperationException("CreateDesktopW failed: " + Marshal.GetLastWin32Error());
    }
    IntPtr hOut = IntPtr.Zero;
    IntPtr hErr = IntPtr.Zero;
    bool ownOut = false;
    bool ownErr = false;
    PROCESS_INFORMATION pi = new PROCESS_INFORMATION();
    try {
      SECURITY_ATTRIBUTES sa = new SECURITY_ATTRIBUTES();
      sa.nLength = Marshal.SizeOf(typeof(SECURITY_ATTRIBUTES));
      sa.bInheritHandle = true;
      if (!string.IsNullOrEmpty(outLog)) {
        Directory.CreateDirectory(Path.GetDirectoryName(Path.GetFullPath(outLog)));
        hOut = CreateFileW(outLog, GENERIC_WRITE, FILE_SHARE_READ | FILE_SHARE_WRITE, ref sa, CREATE_ALWAYS, FILE_ATTRIBUTE_NORMAL, IntPtr.Zero);
        if (hOut == new IntPtr(-1)) throw new InvalidOperationException("CreateFileW stdout failed: " + Marshal.GetLastWin32Error());
        ownOut = true;
      } else {
        hOut = GetStdHandle(-11);
      }
      if (!string.IsNullOrEmpty(errLog)) {
        Directory.CreateDirectory(Path.GetDirectoryName(Path.GetFullPath(errLog)));
        hErr = CreateFileW(errLog, GENERIC_WRITE, FILE_SHARE_READ | FILE_SHARE_WRITE, ref sa, CREATE_ALWAYS, FILE_ATTRIBUTE_NORMAL, IntPtr.Zero);
        if (hErr == new IntPtr(-1)) throw new InvalidOperationException("CreateFileW stderr failed: " + Marshal.GetLastWin32Error());
        ownErr = true;
      } else {
        hErr = ownOut ? hOut : GetStdHandle(-12);
      }

      STARTUPINFO si = new STARTUPINFO();
      si.cb = Marshal.SizeOf(typeof(STARTUPINFO));
      si.lpDesktop = "WinSta0\\" + deskName;
      si.dwFlags = (int)STARTF_USESTDHANDLES;
      si.hStdInput = GetStdHandle(-10);
      si.hStdOutput = hOut;
      si.hStdError = hErr;

      StringBuilder cmd = new StringBuilder();
      cmd.Append('"').Append(filePath).Append('"');
      if (!string.IsNullOrEmpty(arguments)) {
        cmd.Append(' ').Append(arguments);
      }

      bool ok = CreateProcessW(null, cmd, IntPtr.Zero, IntPtr.Zero, true, CREATE_UNICODE_ENVIRONMENT, IntPtr.Zero, cwd, ref si, out pi);
      if (!ok) {
        throw new InvalidOperationException("CreateProcessW failed: " + Marshal.GetLastWin32Error());
      }
      uint wait = WaitForSingleObject(pi.hProcess, timeoutMs <= 0 ? 0xFFFFFFFF : (uint)timeoutMs);
      if (wait == WAIT_TIMEOUT) {
        TerminateProcess(pi.hProcess, 124);
        throw new TimeoutException("Process timed out on isolated desktop " + deskName);
      }
      uint exitCode = 1;
      GetExitCodeProcess(pi.hProcess, out exitCode);
      return unchecked((int)exitCode);
    } finally {
      if (pi.hThread != IntPtr.Zero) CloseHandle(pi.hThread);
      if (pi.hProcess != IntPtr.Zero) CloseHandle(pi.hProcess);
      if (ownOut && hOut != IntPtr.Zero && hOut != new IntPtr(-1)) CloseHandle(hOut);
      if (ownErr && hErr != IntPtr.Zero && hErr != new IntPtr(-1)) CloseHandle(hErr);
      CloseDesktop(hDesk);
    }
  }
}
'@

$rc = [IsolatedDesktopRunner]::Run($FilePath, $Arguments, $WorkingDirectory, $StdOutLog, $StdErrLog, $TimeoutMs)
exit $rc
