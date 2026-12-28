using UnrealBuildTool;

public class PineveilTarget : TargetRules
{
    public PineveilTarget(TargetInfo Target) : base(Target)
    {
        Type = TargetType.Game;
        DefaultBuildSettings = BuildSettingsVersion.Latest;
        IncludeOrderVersion = EngineIncludeOrderVersion.Latest;
        ExtraModuleNames.Add("Pineveil");
    }
}
