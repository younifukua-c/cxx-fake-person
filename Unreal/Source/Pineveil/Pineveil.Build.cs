using UnrealBuildTool;

public class Pineveil : ModuleRules
{
    public Pineveil(ReadOnlyTargetRules Target) : base(Target)
    {
        PCHUsage = PCHUsageMode.UseExplicitOrSharedPCHs;
        PublicDependencyModuleNames.AddRange(new[] {
            "Core", "CoreUObject", "Engine", "EngineSettings", "InputCore", "ApplicationCore"
        });
    }
}
