#include "PineveilPlay.h"
#include "Engine/GameViewportClient.h"
#include "Engine/World.h"
#include "GenericPlatform/GenericPlatformInputDeviceMapper.h"
#include "InputKeyEventArgs.h"
#include "HAL/IConsoleManager.h"
#include "Misc/Paths.h"
#include "Misc/App.h"
#include "Misc/CommandLine.h"
#include "Misc/Crc.h"
#include "Engine/SkeletalMesh.h"
#include "Components/DirectionalLightComponent.h"
#include "Components/SkyLightComponent.h"
#include "Materials/Material.h"
#include "UnrealClient.h"

#if !UE_BUILD_SHIPPING
namespace
{
bool ReportFrames(TArray<double>& Times,const TCHAR* Label)
{
    Times.Sort();
    Manor::FrameReport Report;
    if (!Report.ReadSorted(Times.GetData(),Times.Num())) return false;
    UE_LOG(LogTemp,Display,TEXT("PINEVEIL %s frames=%d fps=%.3f p95ms=%.2f p99ms=%.2f worstms=%.2f p50ms=%.2f low1fps=%.3f over16_67=%d over33_33=%d durationms=%.2f"),
        Label,Times.Num(),Report.Fps,Report.P95,Report.P99,Report.Worst,Report.P50,Report.LowOne,
        Report.Over60,Report.Over30,Report.TotalMs);
    return true;
}

// An existing alternate rig outside Dusk's direct references. Load only after
// gameplay began. Do not replace either live body or advance their animation.
bool CheckDeferredRig()
{
    const TCHAR* Path=TEXT("/Game/Pineveil/Manor/Family/Father/SkeletalMeshes/Father.Father");
    auto* Rig=LoadObject<USkeletalMesh>(nullptr,Path);
    if (!Rig || Rig->GetPathName()!=Path || !Rig->GetSkeleton() || Rig->GetMaterials().IsEmpty()) return false;
    for (const auto& Slot : Rig->GetMaterials())
    {
        const auto* Material=Slot.MaterialInterface.Get();
        if (!Material || Material==UMaterial::GetDefaultMaterial(MD_Surface)) return false;
    }
    UE_LOG(LogTemp,Display,TEXT("PINEVEIL late-rig=%s slots=%d"),Path,Rig->GetMaterials().Num());
    return true;
}
}

// Foreground Development client only. No injected input, rendering changes,
// saves or additional actor queries. Record longer sessions in Unreal Insights.
void APineveilController::SampleRoute()
{
    constexpr int32 Limit=72000;
    if (!Game.Playing)
    {
        if (LastFrameTime>0)
        {
            UE_LOG(LogTemp,Warning,TEXT("PINEVEIL sample cancelled at menu"));
            LastFrameTime=0;
            FrameTimes.Reset();
        }
        return;
    }
    const bool Toggle=WasInputKeyJustPressed(EKeys::F8);
    const bool Recording=LastFrameTime>0;
    if (!Recording && !Toggle) return;
    if (Recording)
    {
        const double Now=FPlatformTime::Seconds();
        FrameTimes.Add((Now-LastFrameTime)*1000);
        LastFrameTime=Now;
        if (!Toggle && FrameTimes.Num()<Limit) return;
        LastFrameTime=0;
    }
    int32 W=0,H=0;
    GetViewportSize(W,H);
    auto Setting=[](const TCHAR* Name)
    {
        auto* Var=IConsoleManager::Get().FindConsoleVariable(Name);
        return Var ? Var->GetFloat() : -1.f;
    };
    UE_LOG(LogTemp,Display,TEXT("PINEVEIL route=%s scene=%s size=%dx%d primary=%.2f secondary=%.2f dynamic=%.0f day=%d minute=%.2f"),
        Recording ? TEXT("end") : TEXT("begin"),*GetWorld()->GetMapName(),W,H,
        Setting(TEXT("r.ScreenPercentage")),Setting(TEXT("r.SecondaryScreenPercentage.GameViewport")),
        Setting(TEXT("r.DynamicRes.OperationMode")),Game.Day,Game.Minute);
    if (Sun && Sky)
    {
        FVector Eye;
        FRotator Direction;
        GetPlayerViewPoint(Eye,Direction);
        UE_LOG(LogTemp,Display,TEXT("PINEVEIL camera=(%s) rotation=(%s) zoom=%.4f sun=(%s) key=%.6f ambient=%.6f"),
            *Eye.ToString(),*Direction.ToString(),Zoom,*Sun->GetComponentRotation().ToString(),Sun->Intensity,Sky->Intensity);
    }
    if (InSurvey())
    {
        UE_LOG(LogTemp,Display,TEXT("PINEVEIL resident %s player %s"),*ResidentRoute.Summary(),*ClickRoute.Summary());
    }
    if (Recording)
    {
        if (!ReportFrames(FrameTimes,TEXT("MANUAL")))
        {
            UE_LOG(LogTemp,Warning,TEXT("PINEVEIL invalid manual intervals"));
        }
        FrameTimes.Reset();
        return;
    }
    FrameTimes.Reset(Limit);
    LastFrameTime=FPlatformTime::Seconds();
}
#endif

// Only in a separately launched, offscreen development process. Input enters
// this controller's input stack, never the desktop or a second running game.
void APineveilController::CheckRun(float Dt)
{
#if !UE_BUILD_SHIPPING
    if (!FApp::IsUnattended() || !FParse::Param(FCommandLine::Get(),TEXT("RenderOffscreen")) ||
        !FParse::Param(FCommandLine::Get(),TEXT("SaveToUserDir"))) return;
    auto* View=GetWorld()->GetGameViewport();
    if (!View || !View->Viewport) return;
    auto Key=[&](const FKey& Button,EInputEvent Event)
    {
        const auto Device=IPlatformInputDeviceMapper::Get().GetDefaultInputDevice();
        InputKey(FInputKeyEventArgs(View->Viewport,Device,Button,Event,FPlatformTime::Cycles64()));
    };
    if (PendingRelease.IsValid())
    {
        Key(PendingRelease,IE_Released);
        PendingRelease=FKey();
    }
    const double Now=FPlatformTime::Seconds();
    if (LastFrameTime && Game.Playing) FrameTimes.Add((Now-LastFrameTime)*1000);
    LastFrameTime=Now;
    StageTime+=Dt;
    auto Matches=[](const TCHAR* Name,int32 Value)
    {
        auto* V=IConsoleManager::Get().FindConsoleVariable(Name);
        return V && V->GetInt()==Value;
    };
    if (!Game.Bath.Available)
    {
        UE_LOG(LogTemp,Error,TEXT("PINEVEIL FAIL Water_closet not usable in this build"));
        FPlatformMisc::RequestExitWithStatus(false,4);
        return;
    }
    if (!Game.HasDrainBoard || !Game.Bath.HasBasin || !Game.Map.Trace || !Supported(Manor::Sill))
    {
        UE_LOG(LogTemp,Error,TEXT("PINEVEIL FAIL kitchen, floor sweep or threshold unavailable"));
        FPlatformMisc::RequestExitWithStatus(false,4);
        return;
    }
    if (StageTime>70 || View->Viewport->GetSizeXY()!=FIntPoint(7680,4320) ||
        !Matches(TEXT("r.ScreenPercentage"),100) ||
        !Matches(TEXT("r.SecondaryScreenPercentage.GameViewport"),100) ||
        !Matches(TEXT("r.DynamicRes.OperationMode"),0))
    {
        UE_LOG(LogTemp,Error,TEXT("PINEVEIL FAIL step=%d size=%s"),TestStage,*View->Viewport->GetSizeXY().ToString());
        FPlatformMisc::RequestExitWithStatus(false,2);
        return;
    }
    auto Tap=[&](const FKey& Button)
    {
        UE_LOG(LogTemp,Display,TEXT("PINEVEIL step=%d key=%s elapsed=%.3f"),TestStage,*Button.ToString(),StageTime);
        Key(Button,IE_Pressed);
        PendingRelease=Button;
        ++TestStage;
        StageTime=0;
    };
    auto Shot=[](const FString& Name)
    {
        FScreenshotRequest::RequestScreenshot(FPaths::Combine(FPaths::ScreenShotDir(),Name+TEXT(".png")),
            true,false,false,FIntRect(),true);
    };
    auto StateId=[&]()
    {
        TArray<uint8> Bytes;
        if (!Yard.IsSet() || !SlotPayload(Bytes))
        {
            UE_LOG(LogTemp,Error,TEXT("PINEVEIL invalid outdoor checkpoint"));
            FPlatformMisc::RequestExitWithStatus(false,2);
            return uint32(0);
        }
        return FCrc::MemCrc32(Bytes.GetData(),Bytes.Num());
    };
    const bool Restart=FParse::Param(FCommandLine::Get(),TEXT("PineveilRestart"));
    if (!TestStage && !Game.Playing && StageTime>.5)
    {
        UE_LOG(LogTemp,Display,TEXT("PINEVEIL title-ready-ms=%.2f resume=%d"),
            (Now-GStartTime)*1000,CanResume?1:0);
        if (CanResume!=Restart)
        {
            UE_LOG(LogTemp,Error,TEXT("PINEVEIL FAIL unexpected slot state"));
            FPlatformMisc::RequestExitWithStatus(false,3);
            return;
        }
        Shot(Restart ? TEXT("relaunch") : TEXT("title"));
        Tap(Restart ? EKeys::F9 : EKeys::Enter);
        return;
    }
    if (Restart)
    {
        if (TestStage==1 && Game.Playing && Game.Location==Manor::Place::Hand)
        {
            UE_LOG(LogTemp,Display,TEXT("PINEVEIL restored-state=%08x"),StateId());
            Shot(TEXT("restored"));
            Tap(EKeys::G);
        }
        else if (TestStage==2 && Game.Playing && Game.Location==Manor::Place::Tabletop && StageTime>1)
        {
            UE_LOG(LogTemp,Display,TEXT("PINEVEIL RESTART PASS"));
            ++TestStage;
            FPlatformMisc::RequestExit(false);
        }
        return;
    }
    switch (TestStage)
    {
    case 1:
        if (Game.Playing && StageTime>.5) Tap(EKeys::G);
        break;
    case 2:
        if (Game.Location==Manor::Place::Hand)
        {
            if (!CheckDeferredRig())
            {
                UE_LOG(LogTemp,Error,TEXT("PINEVEIL FAIL missing alternate rig or fallback material"));
                FPlatformMisc::RequestExitWithStatus(false,4);
                return;
            }
            // Verify packaged UFS access independently of the player's held cup.
            if (!LoadDrawing(1) || !LoadDrawing(2))
            {
                UE_LOG(LogTemp,Error,TEXT("PINEVEIL FAIL missing house drawing"));
                FPlatformMisc::RequestExitWithStatus(false,5);
                return;
            }
            UE_LOG(LogTemp,Display,TEXT("PINEVEIL sheets=2 decoded"));
            UE_LOG(LogTemp,Display,TEXT("PINEVEIL saved-state=%08x"),StateId());
            Shot(TEXT("cup"));
            Tap(EKeys::F5);
        }
        break;
    case 3:
        if (CanResume) Tap(EKeys::G);
        break;
    case 4:
        if (Game.Location==Manor::Place::Tabletop) Tap(EKeys::F9);
        break;
    case 5:
        if (Game.Location==Manor::Place::Hand) Tap(EKeys::O);
        break;
    case 6:
        if (Game.Watching) Tap(EKeys::S);
        break;
    case 7:
        if (Game.Watching && Game.Player.Feet.Y>692) Tap(EKeys::F);
        break;
    case 8:
        if (Manor::Outside(Game.Player.Feet) && Manor::Outside(Game.Father.Feet))
        {
            Shot(TEXT("porch"));
            Tap(EKeys::R);
        }
        break;
    case 9:
        if (!Manor::Outside(Game.Player.Feet) && Game.Father.Travel>2300)
        {
            Shot(TEXT("return"));
            Tap(EKeys::Escape);
        }
        break;
    case 10:
        if (!Game.Watching && Game.Playing && StageTime>1 && FrameTimes.Num()>0)
        {
            if (!ReportFrames(FrameTimes,TEXT("PASS")))
            {
                UE_LOG(LogTemp,Error,TEXT("PINEVEIL FAIL invalid frame intervals"));
                FPlatformMisc::RequestExitWithStatus(false,2);
                return;
            }
            ++TestStage;
            FPlatformMisc::RequestExit(false);
        }
        break;
    }
#endif
}
