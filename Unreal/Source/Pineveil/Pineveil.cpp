#include "PineveilPlay.h"
#include "GameMapsSettings.h"
#include "HAL/IConsoleManager.h"
#include "Modules/ModuleManager.h"

// Select the native game mode in the PC target only. The uncooked map probes
// and original art studies do not need this binary or a cooked class reference.
class FPineveilGame : public FDefaultGameModuleImpl
{
public:
    virtual void StartupModule() override
    {
        UGameMapsSettings::SetGlobalDefaultGameMode(TEXT("/Script/Pineveil.PineveilMode"));
        // Match daily_standard.json without changing the editor or art-study profiles.
        struct FSetting { const TCHAR* Name; int32 Value; };
        const FSetting Profile[]={
            {TEXT("r.ScreenPercentage"),100},
            {TEXT("r.SecondaryScreenPercentage.GameViewport"),100},
            {TEXT("r.DynamicRes.OperationMode"),0},
            {TEXT("r.Shadow.Virtual.Enable"),1},
            {TEXT("r.TSR.History.ScreenPercentage"),100},
            {TEXT("r.AntiAliasingMethod"),4},
            {TEXT("r.DynamicGlobalIlluminationMethod"),1},
            {TEXT("r.ReflectionMethod"),1},
            {TEXT("r.Shadow.Virtual.MaxPhysicalPages"),4096},
            {TEXT("r.Lumen.ScreenProbeGather.DownsampleFactor"),16},
            {TEXT("r.Lumen.Reflections.DownsampleFactor"),1}
        };
        for (const auto& Setting : Profile)
        {
            auto* Variable=IConsoleManager::Get().FindConsoleVariable(Setting.Name);
            if (Variable) Variable->Set(Setting.Value,ECVF_SetByGameSetting);
        }
    }
};
IMPLEMENT_PRIMARY_GAME_MODULE(FPineveilGame, Pineveil, "Pineveil");
