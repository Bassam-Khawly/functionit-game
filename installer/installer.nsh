; FunctionIT — Classic PC Game Setup Wizard Customizations

!macro preInit
  ; Default install directory inside user Games folder (no admin lockouts)
  SetRegView 64
  WriteRegExpandStr HKLM "${INSTALL_REGISTRY_KEY}" InstallLocation "$LOCALAPPDATA\Games\FunctionIT"
  WriteRegExpandStr HKCU "${INSTALL_REGISTRY_KEY}" InstallLocation "$LOCALAPPDATA\Games\FunctionIT"
  SetRegView 32
  WriteRegExpandStr HKLM "${INSTALL_REGISTRY_KEY}" InstallLocation "$LOCALAPPDATA\Games\FunctionIT"
  WriteRegExpandStr HKCU "${INSTALL_REGISTRY_KEY}" InstallLocation "$LOCALAPPDATA\Games\FunctionIT"
!macroend

!macro customHeader
  BrandingText "FunctionIT v1.0.0"
!macroend

!macro customInstall
  ; Create offline save directory so local progress persists immediately
  CreateDirectory "$APPDATA\FunctionIT"
!macroend

!macro customUnInstall
  ; Ask player whether to keep or remove their local saved data
  MessageBox MB_YESNO|MB_ICONQUESTION "Keep your FunctionIT saved game data (levels, weapons, upgrades, and high scores) in %APPDATA%\FunctionIT?" IDYES keep_saves
    RMDir /r "$APPDATA\FunctionIT"
  keep_saves:
!macroend
