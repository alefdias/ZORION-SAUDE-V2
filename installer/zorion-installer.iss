; Template Inno Setup 6 parametrizado para todas as edições do ZORION
#ifndef AppEdition
  #define AppEdition "central"
#endif
#ifndef AppName
  #define AppName "ZORION Central"
#endif
#ifndef AppBinary
  #define AppBinary "zorion-central"
#endif
#ifndef AppId
  #define AppId "{{7A1B2C3D-1001-4E5F-8A9B-000000000001}"
#endif
#ifndef AppVersion
  #define AppVersion "3.5.0"
#endif
#ifndef WelcomeMsg
  #define WelcomeMsg "Este assistente instalará o ZORION no seu computador."
#endif
#ifndef FinishMsg
  #define FinishMsg "Instalação concluída com sucesso!"
#endif
#ifndef ExePath
  #define ExePath "..\src-tauri\target\release\zorion-central.exe"
#endif
#ifndef IconPath
  #define IconPath "..\src-tauri\icons\icon.ico"
#endif
#ifndef InfoBeforePath
  #define InfoBeforePath ""
#endif
#ifndef InfoAfterPath
  #define InfoAfterPath ""
#endif

[Setup]
AppId={#AppId}
AppName={#AppName}
AppVersion={#AppVersion}
AppPublisher=ZORION Saúde
DefaultDirName={autopf}\ZORION\{#AppEdition}
DefaultGroupName={#AppName}
AllowNoIcons=yes
OutputDir=output
OutputBaseFilename={#AppBinary}-{#AppVersion}-Setup
SetupIconFile={#IconPath}
UninstallDisplayIcon={app}\icon.ico
#if InfoBeforePath != ""
InfoBeforeFile={#InfoBeforePath}
#endif
#if InfoAfterPath != ""
InfoAfterFile={#InfoAfterPath}
#endif
Compression=lzma2
SolidCompression=yes
WizardStyle=modern
PrivilegesRequired=lowest

[Languages]
Name: "brazilianportuguese"; MessagesFile: "compiler:Languages\BrazilianPortuguese.isl"

[Messages]
brazilianportuguese.WelcomeLabel2={#WelcomeMsg}
brazilianportuguese.FinishedLabel={#FinishMsg}

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"

[Files]
Source: "{#ExePath}"; DestDir: "{app}"; DestName: "{#AppBinary}.exe"; Flags: ignoreversion
Source: "{#IconPath}"; DestDir: "{app}"; DestName: "icon.ico"; Flags: ignoreversion

[Icons]
Name: "{group}\{#AppName}"; Filename: "{app}\{#AppBinary}.exe"; IconFilename: "{app}\icon.ico"
Name: "{group}\{cm:UninstallProgram,{#AppName}}"; Filename: "{uninstallexe}"; IconFilename: "{app}\icon.ico"
Name: "{autodesktop}\{#AppName}"; Filename: "{app}\{#AppBinary}.exe"; IconFilename: "{app}\icon.ico"; Tasks: desktopicon

[Run]
Filename: "{app}\{#AppBinary}.exe"; Description: "{cm:LaunchProgram,{#StringChange(AppName, '&', '&&')}}"; Flags: nowait postinstall skipifsilent

