#include "PineveilPlay.h"
#include "Engine/GameViewportClient.h"
#include "Engine/World.h"
#include "GenericPlatform/GenericPlatformInputDeviceMapper.h"
#include "InputKeyEventArgs.h"
#include "HAL/IConsoleManager.h"
#include "Misc/Paths.h"
#include "Misc/App.h"
#include "Misc/CommandLine.h"
#include "UnrealClient.h"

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
        FScreenshotRequest::RequestScreenshot(FPaths::Combine(FPaths::ScreenShotDir(),Name+TEXT(".png")),true,false);
    };
    switch (TestStage)
    {
    case 0:
        if (!Game.Playing && StageTime>.5) { Shot(TEXT("title")); Tap(EKeys::Enter); }
        break;
    case 1:
        if (Game.Playing && StageTime>.5) Tap(EKeys::G);
        break;
    case 2:
        if (Game.Location==Manor::Place::Hand) { Shot(TEXT("cup")); Tap(EKeys::F5); }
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
            double Total=0;
            for (double Value : FrameTimes) Total+=Value;
            FrameTimes.Sort();
            const int N=FrameTimes.Num();
            UE_LOG(LogTemp,Display,TEXT("PINEVEIL PASS frames=%d fps=%.3f p95ms=%.2f p99ms=%.2f worstms=%.2f"),
                N,N*1000/Total,FrameTimes[(95*N-1)/100],FrameTimes[(99*N-1)/100],FrameTimes.Last());
            ++TestStage;
            FPlatformMisc::RequestExit(false);
        }
        break;
    }
#endif
}
