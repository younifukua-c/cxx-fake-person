using UnrealBuildTool;

public class Pineveil : ModuleRules
{
    public Pineveil(ReadOnlyTargetRules Target) : base(Target)
    {
        PCHUsage = PCHUsageMode.UseExplicitOrSharedPCHs;
        // These are the two printed sheets only, no document reader or desktop plugin.
        foreach (var Page in new[] { "1", "2" })
            RuntimeDependencies.Add("$(ProjectDir)/Plans/Pineveil-01-" + Page + ".png", StagedFileType.UFS);
        PrivateDependencyModuleNames.Add("NavigationSystem");
        PrivateDependencyModuleNames.Add("PhysicsCore");
        PublicDependencyModuleNames.AddRange(new[] {
            "Core", "CoreUObject", "Engine", "EngineSettings", "InputCore", "ApplicationCore"
        });
    }
}
