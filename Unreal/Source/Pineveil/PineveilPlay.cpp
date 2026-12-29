#include "PineveilPlay.h"
#include "ManorMeterBar.h"
#include "Engine/World.h"
#include "GameFramework/Character.h"
#include "GameTime.h"
#include "InputCoreTypes.h"
#include "UnrealClient.h"
#include "Kismet/GameplayStatics.h"
#include "Misc/App.h"
#include "Misc/CoreDelegates.h"
#include "Misc/CommandLine.h"
#include "Kismet/KismetSystemLibrary.h"

APineveilMode::APineveilMode()
{
    DefaultPawnClass=nullptr;
    HUDClass=APineveilHUD::StaticClass();
    PlayerControllerClass=APineveilController::StaticClass();
}

void APineveilController::BeginPlay()
{
    Super::BeginPlay();
#if !UE_BUILD_SHIPPING
    FString UserDirectory;
    ManualQA=!FApp::IsUnattended() && !FParse::Param(FCommandLine::Get(),TEXT("RenderOffscreen")) &&
        FParse::Param(FCommandLine::Get(),TEXT("PineveilCheck")) &&
        FParse::Param(FCommandLine::Get(),TEXT("SaveToUserDir")) &&
        FParse::Value(FCommandLine::Get(),TEXT("UserDir="),UserDirectory) && !UserDirectory.IsEmpty();
#endif
    FCoreDelegates::ApplicationWillDeactivateDelegate.AddUObject(this,&APineveilController::InterruptClock);
    FCoreDelegates::ApplicationHasReactivatedDelegate.AddUObject(this,&APineveilController::InterruptClock);
    bShowMouseCursor=true;
    FInputModeGameAndUI Mode;
    Mode.SetHideCursorDuringCapture(false);
    Mode.SetLockMouseToViewportBehavior(EMouseLockMode::DoNotLock);
    SetInputMode(Mode);
    if (GetWorld()->GetMapName().EndsWith(TEXT("N01")))
    {
        Ready=BindSurvey();
        if (!Ready) UE_LOG(LogTemp,Error,TEXT("Missing N01 entry, pawn, or actor binding"));
#if !UE_BUILD_SHIPPING
        if (Ready && ManualQA)
            UE_LOG(LogTemp,Display,TEXT("PINEVEIL N01 bound-ms=%.2f"),(FPlatformTime::Seconds()-GStartTime)*1000);
#endif
        return;
    }
    Ready=BindStage();
    CanResume=UGameplayStatics::DoesSaveGameExist(Slot(),0);
    if (!Ready)
    {
        UE_LOG(LogTemp,Error,TEXT("Pineveil cannot bind the Dusk scene"));
        return;
    }
    SyncStage();
    Aim(0);
    UE_LOG(LogTemp,Display,TEXT("PINEVEIL Native title ready"));
#if !UE_BUILD_SHIPPING
    if (ManualQA)
        UE_LOG(LogTemp,Display,TEXT("PINEVEIL manual title-bound-ms=%.2f"),(FPlatformTime::Seconds()-GStartTime)*1000);
#endif
}

FString APineveilController::Slot() const
{
    return FParse::Param(FCommandLine::Get(),TEXT("PineveilCheck")) ?
        TEXT("Pineveil_QA_01") : TEXT("Pineveil_PC_01");
}

void APineveilController::Report(const FString& Text)
{
    Message=Text;
    Feedback=1.6f;
}

bool APineveilController::CareAt(FVector2D& Pixel,float Scale) const
{
    if (InSurvey())
    {
        if (!SurveyVisible || (!Game.Home.Helping && !SurveyCanCare())) return false;
        if (!ProjectWorldLocationToScreen(SurveyResident->GetActorLocation()+FVector(0,0,53),Pixel)) return false;
    }
    else
    {
        if (!Game.Visible() || !(Game.Home.Helping || Game.CanCare())) return false;
        if (!ScreenAt(Game.Father.Feet,Manor::Height(Game.Father.Feet)+141,Pixel)) return false;
    }
    float X=0,Y=0;
    if (!Game.Home.Helping && (!GetMousePosition(X,Y) || (Pixel-FVector2D(X,Y)).Size()>78*Scale)) return false;
    Pixel.X+=51*Scale;
    return true;
}

namespace
{
bool OverFixture(const APineveilController& PC,const FVector& Center,FVector2D& Pixel,float Scale,float Zoom)
{
    const auto& Game=PC.Game;
    if (!Game.ToiletFree() || Game.Holding() || Manor::Outside(Game.Player.Feet)) return false;
    float X=0,Y=0;
    if (!Game.Sees({float(Center.X),float(Center.Y)}) ||
        !PC.GetMousePosition(X,Y) || !PC.ProjectWorldLocationToScreen(Center,Pixel)) return false;
    const auto Delta=FVector2D(X,Y)-Pixel;
    return Delta.Size()<=FMath::Max(18.f,26*Scale*Zoom/1.54f) ||
        (FMath::Abs(Delta.X)<20*Scale && Delta.Y>=-56*Scale && Delta.Y<=0);
}
}

bool APineveilController::BasinAt(FVector2D& Pixel,float Scale) const
{
    return Game.Bath.HasBasin && OverFixture(*this,BasinCenter,Pixel,Scale,Zoom);
}

bool APineveilController::ToiletAt(FVector2D& Pixel,float Scale) const
{
    return OverFixture(*this,ToiletCenter,Pixel,Scale,Zoom);
}

bool APineveilController::EntryAt(FVector2D& Pixel,float Scale) const
{
    float X=0,Y=0;
    if (!GetMousePosition(X,Y) || !ProjectWorldLocationToScreen(HandlePosition(),Pixel)) return false;
    const FVector2D Delta=(FVector2D(X,Y)-Pixel)/Scale;
    // Keep the action alive all the way from the knob to the animated button.
    return Delta.Size()<25 || (FMath::Abs(Delta.X)<=20 && Delta.Y>=-65 && Delta.Y<=0);
}

bool APineveilController::KitchenAt(FVector2D& Pixel,float Scale) const
{
    float X=0,Y=0;
    if (Game.Dishes.Held()>=0 || !Game.HasDrainBoard || !Game.Sees(Game.Map.Parts().BasinEdge()) || Manor::Outside(Game.Player.Feet) ||
        (Game.Location!=Manor::Place::Hand && Game.Location!=Manor::Place::Kitchen)) return false;
    if (!GetMousePosition(X,Y) || !ScreenAt(Game.Map.Parts().BasinEdge(),Manor::DrainHeight,Pixel)) return false;
    const FVector2D Delta=(FVector2D(X,Y)-Pixel)/Scale;
    return Delta.Size()<=FMath::Max(18.f,16*Zoom/1.54f) ||
        (FMath::Abs(Delta.X)<=20 && Delta.Y>=-60 && Delta.Y<=0);
}

void APineveilController::Click(FVector2D Pixel,float Size)
{
    FVector2D At;
    if (CareAt(At,Size) && (At-Pixel).Size()<=20*Size)
    {
        Game.Care();
        return;
    }
    auto Hit=[&](Manor::Point P,float Z,float Radius)
    {
        return ScreenAt(P,Z,At) && (At-Pixel).Size()<=Radius*Size;
    };
    const int Panel=PanelAt(At,Size);
    if (Panel>=0)
    {
        Game.Slide(Panel);
        return;
    }
    if (EntryAt(At,Size))
    {
        Game.UseDoor();
        return;
    }
    if (Game.Visible() && Hit(Game.Father.Feet,Manor::Height(Game.Father.Feet)+105,39))
    {
        Offset=FVector2D::ZeroVector;
        if (Game.Watching) Game.Follow(); else Game.Watch();
        return;
    }
    const bool Held=Game.Location==Manor::Place::Hand;
    if (CleanAt(At,Size))
    {
        Game.Clean();
        return;
    }
    Manor::BowlPlace To;
    if (const int I=DishAt(At,Size,&To); I>=0)
    {
        Game.Dish(I,To);
        return;
    }
    if (KitchenAt(At,Size))
    {
        if (Held) Game.Put(Game.Map.Parts().BasinEdge());
        else Game.Take();
        return;
    }
    if (BasinAt(At,Size))
    {
        Game.WashHands();
        return;
    }
    if (ToiletAt(At,Size))
    {
        Game.UseToilet();
        return;
    }
    if (!Manor::Outside(Game.Player.Feet) && Game.Sees(Game.Map.Parts().Cup()) && Hit(Game.Map.Parts().Cup(),Manor::TableHeight,19))
    {
        if (Held) Game.Put(Game.Map.Parts().Cup());
        else if (Game.Location==Manor::Place::Tabletop) Game.Take();
        return;
    }
    if (Game.Location==Manor::Place::Ground &&
        Game.Sees(Game.Cup) && Manor::Outside(Game.Cup)==Manor::Outside(Game.Player.Feet) &&
        Hit(Game.Cup,Manor::Height(Game.Cup)+5,19))
    {
        Game.Take();
        return;
    }
    Manor::Point Destination;
    if (FloorAt(Pixel,Destination) && Supported(Destination) && Game.Go(Destination) && !Game.Watching)
        Offset=FVector2D::ZeroVector;
}

void APineveilController::InterruptClock()
{
    Pen.Work.Cancel();
    Crops.Cancel();
    Carry.Cancel();
    PendingSlot=nullptr;
#if !UE_BUILD_SHIPPING
    if (ManualQA && LastFrameTime>0)
    {
        UE_LOG(LogTemp,Warning,TEXT("PINEVEIL sample cancelled on interruption"));
        LastFrameTime=0;
        FrameTimes.Reset();
    }
#endif
    DragPaper=false;
    Clock.Suspend();
    OnStick=false;
}

void APineveilController::PlayerTick(float Dt)
{
    Super::PlayerTick(Dt);
    if (!Ready) return;
    bool Foreground=FApp::HasFocus();
#if !UE_BUILD_SHIPPING
    Foreground|=FApp::IsUnattended() && FParse::Param(FCommandLine::Get(),TEXT("RenderOffscreen"))
        && FParse::Param(FCommandLine::Get(),TEXT("PineveilCheck"));
#endif
    if (!Foreground || UGameplayStatics::IsGamePaused(this))
    {
        InterruptClock();
        return;
    }
#if !UE_BUILD_SHIPPING
    if (ManualQA) SampleRoute();
#endif
    if (InSurvey())
    {
        const float Elapsed=GetWorld()->GetTime().GetDeltaRealTimeSeconds();
        if (Clock.Accept(Foreground,false,Elapsed)) SurveyInput(Elapsed);
        else { Pen.Work.Cancel(); Crops.Cancel(); Carry.Cancel(); PendingSlot=nullptr; }
        return;
    }
    int32 W=0,H=0;
    GetViewportSize(W,H);
    const float Size=FMath::Max(.5f,FMath::Min(W/1600.f,H/900.f));
    float X=0,Y=0;
    const bool Cursor=GetMousePosition(X,Y);
    const FVector2D Pixel(X,Y);
    auto Press=[this](const FKey& K){ return WasInputKeyJustPressed(K); };
    auto Held=[this](const FKey& K){ return IsInputKeyDown(K); };
    const bool Left=Cursor && Press(EKeys::LeftMouseButton);
    Feedback=FMath::Max(0.f,Feedback-Dt);
    if (ReadPaper(Pixel,Cursor,W,H,Size))
    {
        if (Clock.Accept(Foreground,false,GetWorld()->GetTime().GetDeltaRealTimeSeconds()))
        {
            Game.Step(GetWorld()->GetTime().GetDeltaRealTimeSeconds());
            SettleYard();
        }
        SyncStage();
        Aim(Dt);
        return;
    }
    if (!Game.Playing)
    {
        const bool Menu=Left && FMath::Abs(X-W*.5f)<155*Size;
        if (!Suspended && Press(EKeys::F6))
        {
#if !UE_BUILD_SHIPPING
            if (ManualQA)
                UE_LOG(LogTemp,Display,TEXT("PINEVEIL N01 request-ms=%.2f"),(FPlatformTime::Seconds()-GStartTime)*1000);
#endif
            UGameplayStatics::OpenLevel(this,TEXT("/Game/Pineveil/Daily/N01"));
            return;
        }
        if (Press(EKeys::Enter) || (Menu && FMath::Abs(Y-H*.5f)<26*Size))
        {
            if (Suspended) Game.Playing=true;
            else
            {
                Game.Start();
                BeginYard();
            }
            Suspended=false;
            ResetLens();
        }
        else if (Press(EKeys::F9) || (Menu && FMath::Abs(Y-H*.5f-70*Size)<26*Size))
        {
            if (!ReadSlot()) Report(TEXT("未找到可用的本机存档"));
        }
        else if (Press(EKeys::Escape))
            UKismetSystemLibrary::QuitGame(this,this,EQuitPreference::Quit,false);
    }
    else
    {
        if (Press(EKeys::Escape))
        {
            if (Game.Watching) { Game.Watch(); Offset=FVector2D::ZeroVector; }
            else { Game.Playing=false; OnStick=false; Suspended=true; }
        }
        if (Press(EKeys::O)) { Offset=FVector2D::ZeroVector; Game.Watch(); }
        if (Press(EKeys::F)) { Offset=FVector2D::ZeroVector; Game.Follow(); }
        if (Press(EKeys::C)) Game.Care();
        if (Press(EKeys::Q)) DesiredOrbit-=45;
        if (Press(EKeys::R)) DesiredOrbit+=45;
        if (Press(EKeys::Home)) ResetLens();
        // Full game viewport including HUD. Never use the active desktop.
        if (Press(EKeys::F10) && !FScreenshotRequest::IsScreenshotRequested())
            FScreenshotRequest::RequestScreenshot(true,true);
        if (Press(EKeys::F5)) Report(WriteSlot()?TEXT("已保存"):TEXT("保存失败"));
        if (Press(EKeys::F9)) Report(ReadSlot()?TEXT("已读取"):TEXT("存档不可用"));
        if (Press(EKeys::E)) Game.UseDoor();
        if (Press(EKeys::G))
        {
            if (const int I=Game.Dishes.Held(); I>=0)
                Game.Dish(I,Manor::BowlPlace::Floor,Game.Player.Feet);
            else if (Game.Location==Manor::Place::Hand)
                Game.Put(Manor::Distance(Game.Player.Feet,Game.Map.Parts().Cup())<68 ? Game.Map.Parts().Cup() : Game.Player.Feet);
            else Game.Take();
        }
        const FVector2D Stick=(Pixel-FVector2D(115*Size,H-115*Size))/Size;
        const bool OverStats=Cursor && Manor::MeterBar(float(W),Size).Hit(X,Y)>=0;
        if (Left && !OverStats)
        {
            OnStick=Stick.Size()<=80;
            if (!OnStick) Click(Pixel,Size);
        }
        if (!Held(EKeys::LeftMouseButton)) OnStick=false;
        if (Cursor && !OverStats && Press(EKeys::RightMouseButton))
        {
            Manor::Point Target;
            if (FloorAt(Pixel,Target) && Supported(Target))
            {
                if (const int I=Game.Dishes.Held(); I>=0) Game.Dish(I,Manor::BowlPlace::Floor,Target);
                else Game.Put(Target);
            }
        }
        const int Wheel=int(Press(EKeys::MouseScrollUp))-int(Press(EKeys::MouseScrollDown));
        if (Wheel && Cursor && !OverStats)
        {
            const float NewZoom=FMath::Clamp(Zoom*(Wheel>0?1.16f:1/1.16f),.62f,12.f);
            Manor::Point Anchor;
            if (FloorAt(Pixel,Anchor))
            {
                const FVector2D Shift=(FVector2D(Anchor.X,Anchor.Y)-Focus)*(1-Zoom/NewZoom);
                Offset+=Shift;
                Focus+=Shift;
            }
            Zoom=NewZoom;
        }
        FVector2D Axes(int(Held(EKeys::D))-int(Held(EKeys::A)),int(Held(EKeys::S))-int(Held(EKeys::W)));
        if (OnStick && Stick.Size()>10) Axes=Stick.GetSafeNormal();
        if (!Axes.IsNearlyZero()) Offset=FVector2D::ZeroVector;
        const FVector2D Direction=Axes.GetRotated(Orbit);
        // The world clamps physics delta to 400 ms by default. Use the
        // undilated frame duration before that clamp, never wall clock time.
        if (Clock.Accept(Foreground,!Game.Playing,GetWorld()->GetTime().GetDeltaRealTimeSeconds()))
        {
            Game.Step(GetWorld()->GetTime().GetDeltaRealTimeSeconds(),{float(Direction.X),float(Direction.Y)});
            SettleYard();
        }
    }
    SyncStage();
    Aim(Dt);
    if (FParse::Param(FCommandLine::Get(),TEXT("PineveilCheck"))) CheckRun(Dt);
}
