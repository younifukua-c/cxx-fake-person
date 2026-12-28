using UnrealBuildTool;

public class Pineveil : ModuleRules
{
    public Pineveil(ReadOnlyTargetRules Target) : base(Target)
    {
        PCHUsage = PCHUsageMode.UseExplicitOrSharedPCHs;
        PrivateDependencyModuleNames.Add("NavigationSystem");
        PrivateDependencyModuleNames.Add("PhysicsCore");
        PublicDependencyModuleNames.AddRange(new[] {
            "Core", "CoreUObject", "Engine", "EngineSettings", "InputCore", "ApplicationCore"
        });
    }
}
