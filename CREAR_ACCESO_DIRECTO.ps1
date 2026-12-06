$ErrorActionPreference = 'Stop'
$appDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$electronExe = Join-Path $appDir 'node_modules\electron\dist\electron.exe'
$iconIco = Join-Path $appDir 'desktop\icon.ico'

if (-not (Test-Path $electronExe)) {
    Write-Error "No se encuentra electron.exe en $electronExe. Ejecuta INICIAR_COACH.bat primero."
    exit 1
}

# Helper to stamp System.AppUserModel.ID onto a .lnk so Windows taskbar groups and pins cleanly
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;

public static class ShortcutAppId {
    [StructLayout(LayoutKind.Sequential, Pack = 4)]
    public struct PROPERTYKEY {
        public Guid fmtid;
        public uint pid;
    }

    [StructLayout(LayoutKind.Explicit)]
    public struct PROPVARIANT {
        [FieldOffset(0)] public ushort vt;
        [FieldOffset(8)] public IntPtr pwszVal;
    }

    [ComImport, Guid("886D8EEB-8CF2-4446-8D02-CDBA1DBDCF99"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IPropertyStore {
        int GetCount(out uint cProps);
        int GetAt(uint iProp, out PROPERTYKEY pkey);
        int GetValue(ref PROPERTYKEY key, out PROPVARIANT pv);
        int SetValue(ref PROPERTYKEY key, ref PROPVARIANT pv);
        int Commit();
    }

    [DllImport("shell32.dll", CharSet = CharSet.Unicode, PreserveSig = false)]
    static extern void SHGetPropertyStoreFromParsingName(
        string pszPath,
        IntPtr pbc,
        uint flags,
        ref Guid riid,
        [MarshalAs(UnmanagedType.Interface)] out IPropertyStore ppv
    );

    [DllImport("ole32.dll")]
    static extern int PropVariantClear(ref PROPVARIANT pvar);

    public static void SetAppUserModelId(string lnkPath, string appId) {
        Guid iid = new Guid("886D8EEB-8CF2-4446-8D02-CDBA1DBDCF99");
        IPropertyStore store;
        SHGetPropertyStoreFromParsingName(lnkPath, IntPtr.Zero, 2 /* GPS_READWRITE */, ref iid, out store);
        PROPERTYKEY key = new PROPERTYKEY {
            fmtid = new Guid("9F4C2855-9F79-4B39-A8D0-E1D42DE1D5F3"),
            pid = 5 // System.AppUserModel.ID
        };
        PROPVARIANT pv = new PROPVARIANT {
            vt = 31, // VT_LPWSTR
            pwszVal = Marshal.StringToCoTaskMemUni(appId)
        };
        try {
            Marshal.ThrowExceptionForHR(store.SetValue(ref key, ref pv));
            Marshal.ThrowExceptionForHR(store.Commit());
        } finally {
            PropVariantClear(ref pv);
            Marshal.ReleaseComObject(store);
        }
    }
}
"@

$shell = New-Object -ComObject WScript.Shell
$targets = @(
    (Join-Path $appDir 'MAVA LoL Coach.lnk'),
    (Join-Path ([Environment]::GetFolderPath('Desktop')) 'MAVA LoL Coach.lnk'),
    (Join-Path ([Environment]::GetFolderPath('Programs')) 'MAVA LoL Coach.lnk')
)
$taskbarLnk = Join-Path $env:APPDATA 'Microsoft\Internet Explorer\Quick Launch\User Pinned\TaskBar\MAVA LoL Coach.lnk'
if (Test-Path $taskbarLnk) { $targets += $taskbarLnk }

foreach ($lnkPath in $targets) {
    $parent = Split-Path -Parent $lnkPath
    if (-not (Test-Path $parent)) { New-Item -ItemType Directory -Path $parent -Force | Out-Null }
    $lnk = $shell.CreateShortcut($lnkPath)
    $lnk.TargetPath = $electronExe
    $lnk.Arguments = "`"$appDir`""
    $lnk.WorkingDirectory = $appDir
    $lnk.IconLocation = "$iconIco,0"
    $lnk.Description = 'MAVA LoL Coach'
    $lnk.Save()
    [ShortcutAppId]::SetAppUserModelId($lnkPath, 'com.mava.lolcoach.desktop')
    Write-Host "Acceso directo actualizado: $lnkPath"
}
