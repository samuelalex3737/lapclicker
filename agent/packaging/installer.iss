; The Windows setup file for LapClicker (Inno Setup 6). Built by scripts/build_installer.py, which
; passes AppVersion, SourceDir (the PyInstaller folder), OutputDir and IconFile.
;
; Needs administrator rights for two things: Program Files, and one firewall rule so phones on the
; same network can connect. LapClicker itself always runs as the signed-in person, never elevated.
; (/CURRENTUSER on the command line installs for one person without either; Windows then asks about
; the firewall the first time LapClicker runs.)

#define AppName "LapClicker"
#define AppExe "LapClicker.exe"
#define AppUrl "https://lapclicker.vercel.app"

[Setup]
; Never change AppId: it is how Windows recognises an update of the same program.
AppId={{7C1B5E0A-5D0B-4B39-9A63-2F6C0E8D4A17}
AppName={#AppName}
AppVersion={#AppVersion}
AppVerName={#AppName} {#AppVersion}
AppPublisher={#AppName}
AppPublisherURL={#AppUrl}
AppSupportURL={#AppUrl}
AppUpdatesURL={#AppUrl}
VersionInfoVersion={#AppVersion}
VersionInfoDescription={#AppName} setup
DefaultDirName={autopf}\{#AppName}
DisableProgramGroupPage=yes
DisableDirPage=auto
PrivilegesRequired=admin
PrivilegesRequiredOverridesAllowed=commandline
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0.17763
OutputDir={#OutputDir}
OutputBaseFilename={#AppName}-Setup-{#AppVersion}
SetupIconFile={#IconFile}
UninstallDisplayIcon={app}\{#AppExe}
UninstallDisplayName={#AppName}
WizardStyle=modern
Compression=lzma2/max
SolidCompression=yes
; An update closes the running copy by itself (the tray icon has no window to ask).
CloseApplications=force
RestartApplications=no

[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"

[Tasks]
Name: "startatlogin"; Description: "Start LapClicker when I sign in (so the phone can always connect)"
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; Flags: unchecked

[InstallDelete]
; Libraries from an older version must not mix with the new ones.
Type: filesandordirs; Name: "{app}\_internal"

[Files]
Source: "{#SourceDir}\*"; DestDir: "{app}"; Flags: recursesubdirs createallsubdirs ignoreversion

[Icons]
Name: "{autoprograms}\{#AppName}"; Filename: "{app}\{#AppExe}"
Name: "{autodesktop}\{#AppName}"; Filename: "{app}\{#AppExe}"; Tasks: desktopicon

[Run]
; One rule, for this program only and only from the local network. All network types, because
; Windows calls most home Wi-Fi "public". Old rules go first: an earlier "Cancel" in Windows' own
; firewall question leaves a block that would win.
Filename: "{sys}\netsh.exe"; Parameters: "advfirewall firewall delete rule name=all program=""{app}\{#AppExe}"""; Flags: runhidden; Check: IsAdminInstallMode; StatusMsg: "Letting phones on this network connect..."
Filename: "{sys}\netsh.exe"; Parameters: "advfirewall firewall add rule name=""{#AppName}"" dir=in action=allow program=""{app}\{#AppExe}"" remoteip=localsubnet profile=any enable=yes"; Flags: runhidden; Check: IsAdminInstallMode
Filename: "{app}\{#AppExe}"; Parameters: "--start-at-login on"; Flags: runasoriginaluser runhidden; Tasks: startatlogin; StatusMsg: "Setting up start at sign-in..."
Filename: "{app}\{#AppExe}"; Parameters: "--start-at-login off"; Flags: runasoriginaluser runhidden; Tasks: not startatlogin
Filename: "{app}\{#AppExe}"; Description: "Start LapClicker and pair a phone"; Flags: nowait postinstall skipifsilent runasoriginaluser

[UninstallRun]
Filename: "{sys}\taskkill.exe"; Parameters: "/F /IM {#AppExe}"; Flags: runhidden; RunOnceId: "Close"
Filename: "{app}\{#AppExe}"; Parameters: "--start-at-login off"; Flags: runhidden; RunOnceId: "StartAtLogin"
Filename: "{sys}\netsh.exe"; Parameters: "advfirewall firewall delete rule name=all program=""{app}\{#AppExe}"""; Flags: runhidden; RunOnceId: "Firewall"; Check: IsAdminInstallMode

[UninstallDelete]
Type: filesandordirs; Name: "{app}\_internal"

[Code]
{ Paired phones and settings stay unless the person says otherwise; a silent uninstall keeps them. }
procedure CurUninstallStepChanged(CurUninstallStep: TUninstallStep);
var
  Data: String;
begin
  if CurUninstallStep <> usPostUninstall then Exit;
  Data := ExpandConstant('{%USERPROFILE}\.lapclicker');
  if not DirExists(Data) then Exit;
  if SuppressibleMsgBox('Also remove your paired phones, shortcuts and settings?' + #13#10#13#10 +
     'Choose No if you plan to install LapClicker again.', mbConfirmation, MB_YESNO or MB_DEFBUTTON2, IDNO) = IDYES then
    DelTree(Data, True, True, True);
end;
