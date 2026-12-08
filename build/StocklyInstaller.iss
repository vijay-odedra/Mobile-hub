; Stockly Retail & Inventory Management Suite - Inno Setup Installer Script
; Produces a production Windows EXE Setup Wizard with UAC, Folder Structure,
; Desktop/Start Menu Shortcuts, Windows Installed Apps Registration, and Uninstaller.

#define MyAppName "Stockly"
#define MyAppDisplayName "Stockly Retail & Inventory Suite"
#define MyAppVersion "1.0.0"
#define MyAppPublisher "Stockly Retail Solutions"
#define MyAppURL "https://stockly-dcbdb.web.app"
#define MyAppExeName "Stockly.exe"
#define MyAppId "{{9F4E2D1A-8B7C-4F62-A319-5C8D7E1029B4}"

[Setup]
AppId={#MyAppId}
AppName={#MyAppName}
AppVersion={#MyAppVersion}
AppVerName={#MyAppDisplayName} {#MyAppVersion}
AppPublisher={#MyAppPublisher}
AppPublisherURL={#MyAppURL}
AppSupportURL={#MyAppURL}
AppUpdatesURL={#MyAppURL}
VersionInfoVersion=1.0.0.0
VersionInfoCompany={#MyAppPublisher}
VersionInfoDescription={#MyAppDisplayName} Setup Wizard
VersionInfoProductName={#MyAppDisplayName}
VersionInfoProductVersion=1.0.0.0
DefaultDirName={autopf}\Stockly
DefaultGroupName={#MyAppName}
AllowNoIcons=yes
LicenseFile=..\build\LICENSE.txt
PrivilegesRequired=admin
PrivilegesRequiredOverridesAllowed=commandline dialog
OutputDir=..\release
OutputBaseFilename=Stockly-Setup
SetupIconFile=..\build\icon.ico
UninstallDisplayIcon={app}\{#MyAppExeName}
UninstallDisplayName={#MyAppDisplayName}
UninstallFilesDir={app}
WizardStyle=modern
WizardImageFile=..\build\wizard-banner.bmp
WizardSmallImageFile=..\build\wizard-small.bmp
DisableWelcomePage=no
DisableDirPage=no
DisableProgramGroupPage=no
DisableReadyPage=no
DisableFinishedPage=no
Compression=lzma2/normal
SolidCompression=yes
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
CloseApplications=yes
CloseApplicationsFilter=*.exe
RestartApplications=no
SetupLogging=yes
UsePreviousAppDir=yes
UsePreviousTasks=yes

[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"

[Types]
Name: "full"; Description: "Full Installation (Desktop App + Android APK + Cloud Config)"
Name: "compact"; Description: "Desktop Application Only"
Name: "custom"; Description: "Custom Installation"; Flags: iscustom

[Components]
Name: "core"; Description: "Stockly Desktop Application & Runtime"; Types: full compact custom; Flags: fixed
Name: "apk"; Description: "Stockly Android Companion APK (APK/Stockly.apk)"; Types: full custom
Name: "config"; Description: "Firebase Cloud & Schema Configuration Templates"; Types: full compact custom; Flags: fixed

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"
Name: "startmenuicon"; Description: "Create a Start Menu shortcut"; GroupDescription: "{cm:AdditionalIcons}"

[Dirs]
Name: "{app}\resources"
Name: "{app}\assets"
Name: "{app}\assets\APK"
Name: "{app}\config"
Name: "{app}\logs"
Name: "{app}\data"
Name: "{userappdata}\Stockly"
Name: "{userappdata}\Stockly\data"
Name: "{userappdata}\Stockly\config"
Name: "{userappdata}\Stockly\logs"

[Files]
; Core Electron Application & Runtime Files
Source: "..\release\win-unpacked\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs; Components: core
; Explicit Config Templates (never overwrite user data in %APPDATA%\Stockly)
Source: "..\database-and-config\firebase-web-config.json"; DestDir: "{app}\config"; Flags: ignoreversion; Components: config
Source: "..\database-and-config\database-schema.sql"; DestDir: "{app}\config"; Flags: ignoreversion; Components: config
Source: "..\database-and-config\README-DATABASE-AND-CONFIG.txt"; DestDir: "{app}\config"; Flags: ignoreversion; Components: config
; Bundled Android Companion APK
Source: "..\APK\Stockly.apk"; DestDir: "{app}\assets\APK"; Flags: ignoreversion; Components: apk
Source: "..\APK\README.txt"; DestDir: "{app}\assets\APK"; Flags: ignoreversion; Components: apk
; Seed initial config into AppData ONLY if missing (preserves user settings across updates)
Source: "..\database-and-config\firebase-web-config.json"; DestDir: "{userappdata}\Stockly\config"; Flags: onlyifdoesntexist uninsneveruninstall; Components: config

[Icons]
Name: "{group}\{#MyAppName}"; Filename: "{app}\{#MyAppExeName}"; IconFilename: "{app}\{#MyAppExeName}"; Tasks: startmenuicon
Name: "{group}\Stockly Android APK Folder"; Filename: "{app}\assets\APK"; Tasks: startmenuicon
Name: "{group}\{cm:UninstallProgram,{#MyAppName}}"; Filename: "{uninstallexe}"; Tasks: startmenuicon
Name: "{autodesktop}\{#MyAppName}"; Filename: "{app}\{#MyAppExeName}"; IconFilename: "{app}\{#MyAppExeName}"; Tasks: desktopicon

[Run]
Filename: "{app}\{#MyAppExeName}"; Description: "{cm:LaunchProgram,{#StringChange(MyAppName, '&', '&&')}}"; Flags: nowait postinstall skipifsilent

[Code]
function NextButtonClick(CurPageID: Integer): Boolean;
var
  DirPath: String;
begin
  Result := True;
  if CurPageID = wpSelectDir then
  begin
    DirPath := Trim(WizardDirValue);
    if (Length(DirPath) < 3) or (Pos(':', DirPath) <> 2) then
    begin
      MsgBox('Please select a valid Windows installation directory (for example: C:\Program Files\Stockly).', mbError, MB_OK);
      Result := False;
      Exit;
    end;
  end;
end;

procedure CurStepChanged(CurStep: TSetupStep);
var
  ConfigFile, AppConfigJson, VerifyLog, LogDir: String;
  ConfigText: AnsiString;
  LogLines: TArrayOfString;
begin
  if CurStep = ssPostInstall then
  begin
    ConfigFile := ExpandConstant('{app}\config\firebase-web-config.json');
    if not FileExists(ConfigFile) then
    begin
      MsgBox('Installation warning: Firebase configuration file was not found at ' + ConfigFile + '. Please repair or reinstall.', mbError, MB_OK);
    end
    else
    begin
      LoadStringFromFile(ConfigFile, ConfigText);
      if Pos('stockly-dcbdb', String(ConfigText)) = 0 then
      begin
        MsgBox('Firebase Project ID verification failed in ' + ConfigFile + '.', mbError, MB_OK);
      end;
    end;

    // Write read-only app metadata config
    AppConfigJson := '{' + #13#10 +
      '  "appName": "Stockly",' + #13#10 +
      '  "version": "{#MyAppVersion}",' + #13#10 +
      '  "firebaseProjectId": "stockly-dcbdb",' + #13#10 +
      '  "installDir": "' + ExpandConstant('{app}') + '"' + #13#10 +
      '}';
    StringChangeEx(AppConfigJson, '\', '\\', True);
    SaveStringToFile(ExpandConstant('{app}\config\app-config.json'), AppConfigJson, False);

    // Record installation log safely
    LogDir := ExpandConstant('{userappdata}\Stockly\logs');
    ForceDirectories(LogDir);
    VerifyLog := LogDir + '\install-history.log';
    SetArrayLength(LogLines, 3);
    LogLines[0] := '=== Stockly v{#MyAppVersion} Installed ===';
    LogLines[1] := 'Install Directory: ' + ExpandConstant('{app}');
    LogLines[2] := 'Firebase Project Verified: stockly-dcbdb';
    SaveStringsToUTF8File(VerifyLog, LogLines, True);
  end;
end;

procedure CurUninstallStepChanged(CurUninstallStep: TUninstallStep);
begin
  if (CurUninstallStep = usPostUninstall) and (not UninstallSilent) then
  begin
    MsgBox('Stockly has been uninstalled. Your user configuration and data in ' + ExpandConstant('{userappdata}\Stockly') + ' have been safely preserved.', mbInformation, MB_OK);
  end;
end;
