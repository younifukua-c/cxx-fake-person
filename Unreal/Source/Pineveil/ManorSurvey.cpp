#include "PineveilPlay.h"
#include "ManorService.h"
#include "ManorMeterBar.h"
#include "Components/DirectionalLightComponent.h"
#include "Components/SkyLightComponent.h"
#include "Animation/SkeletalMeshActor.h"
#include "Camera/CameraActor.h"
#include "Components/CapsuleComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Components/SkeletalMeshComponent.h"
#include "Engine/World.h"
#include "EngineUtils.h"
#include "GameFramework/Character.h"
#include "GameFramework/CharacterMovementComponent.h"
#include "GameFramework/PlayerStart.h"
#include "Kismet/GameplayStatics.h"
#include "CollisionQueryParams.h"
#include "Components/SceneComponent.h"
#include "Misc/ConfigCacheIni.h"

bool APineveilController::BindSurvey()
{
    APlayerStart* Start=nullptr;
    const FName Stations[]={TEXT("use.Store"),TEXT("use.Prep"),TEXT("use.Serve"),TEXT("use.Pause")};
    static_assert(UE_ARRAY_COUNT(Stations)==Manor::Service::Count);
    ServicePoints.SetNum(Manor::Service::Count);
    FString ItemKey;
    if (!GConfig->GetString(TEXT("Pineveil.N01"),TEXT("ServiceItem"),ItemKey,GGameIni)) return false;
    ErrandItemId=FName(*ItemKey);
    FBox Floor(ForceInit);
    UStaticMeshComponent* Soil=nullptr;
    TArray<UStaticMeshComponent*> Faces;
    bool DuplicateSoil=false;
    AActor* Coop=nullptr;
    TArray<AActor*> Plantings;
    bool DuplicateCoop=false;
    for (TActorIterator<AActor> It(GetWorld()); It; ++It)
    {
        auto* A=*It;
        if (!A->ActorHasTag(TEXT("N01"))) continue;
        if (A->ActorHasTag(TEXT("Role.Keeper")))
        {
            if (SurveyPawn || A->ActorHasTag(TEXT("Role.Resident"))) return false;
            SurveyPawn=SurveyCharacter(*A,TEXT("Keeper"));
            if (!SurveyPawn) return false;
            continue;
        }
        if (A->ActorHasTag(TEXT("Role.Resident")))
        {
            if (!BindHousemate(*A))
            {
                UE_LOG(LogTemp,Error,TEXT("N01 rejected Role.Resident %s. Check HousemateId, HousemateClass, mesh, animation and collision. No substitute."),*A->GetName());
                return false;
            }
            continue;
        }
        if (A->Tags.Num()<3) continue;
        if (A->ActorHasTag(TEXT("Role.SoilFinish")))
        {
            Faces.Add(A->FindComponentByClass<UStaticMeshComponent>());
            continue;
        }
        if (A->ActorHasTag(TEXT("Role.Soil")))
        {
            if (Soil) DuplicateSoil=true;
            Soil=A->FindComponentByClass<UStaticMeshComponent>();
        }
        if (A->ActorHasTag(TEXT("Role.Floor")) || A->ActorHasTag(TEXT("Role.Soil")) ||
            A->ActorHasTag(TEXT("Role.Stair")) ||
            A->ActorHasTag(TEXT("Role.Deck")))
            Floor+=A->GetComponentsBoundingBox();
        if (A->ActorHasTag(TEXT("Role.View"))) Lens=Cast<ACameraActor>(A);
        if (A->ActorHasTag(TEXT("Role.Entry"))) Start=Cast<APlayerStart>(A);
        const FName Id=A->Tags[1];
        if (!Carry.Register(*A,Id)) return false;
        if (A->ActorHasTag(TEXT("Role.Wash")))
        {
            if (WashMarks.Contains(Id)) return false;
            WashMarks.Add(Id,A);
            continue;
        }
        if (A->ActorHasTag(TEXT("Role.Crops")))
        {
            Plantings.Add(A);
            continue;
        }
        if (A->ActorHasTag(TEXT("Role.Coop")))
        {
            if (Coop) DuplicateCoop=true;
            Coop=A;
        }
        if (Id==ErrandItemId && A->ActorHasTag(TEXT("Role.Dish")))
        {
            if (ErrandItem.IsValid()) return false;
            ErrandItem=A;
        }
        if (A->ActorHasTag(TEXT("Role.Sun"))) Sun=A->FindComponentByClass<UDirectionalLightComponent>();
        if (A->ActorHasTag(TEXT("Role.Sky"))) Sky=A->FindComponentByClass<USkyLightComponent>();
        if (A->ActorHasTag(TEXT("Role.Service")) && A->GetAttachParentActor())
            for (int I=0; I<ServicePoints.Num(); ++I)
                if (Id==Stations[I]) ServicePoints[I]=A;
        if (Id.ToString().EndsWith(TEXT(".packet")))
        {
            Paper=A->FindComponentByClass<UStaticMeshComponent>();
            if (!Paper) return false;
            PrintId=Id;
            Paper->SetMobility(EComponentMobility::Movable);
            Paper->SetCollisionResponseToAllChannels(ECR_Ignore);
            Paper->SetCollisionResponseToChannel(ECC_Visibility,ECR_Block);
            Paper->SetCollisionEnabled(ECollisionEnabled::QueryOnly);
        }
        else if (!A->ActorHasTag(TEXT("Role.Leaf")) && !A->ActorHasTag(TEXT("Role.Seat"))) continue;
        else if (auto* Mesh=A->FindComponentByClass<UStaticMeshComponent>())
            Mesh->SetCanEverAffectNavigation(true);
        if (Fixtures.Contains(Id)) return false;
        Fixtures.Add(Id,A);
        AtRest.Add(Id,A->GetActorTransform());
    }
    // A packaged level must not silently downgrade a configured household.
    if (!Housemate.IsValid())
    {
        for (const auto* Setting : {TEXT("HousemateClass"),TEXT("HousemateBodyMesh"),TEXT("HousemateAnimClass")})
        {
            FString Expected;
            if (GConfig->GetString(TEXT("Pineveil.N01"),Setting,Expected,GGameIni) && !Expected.IsEmpty())
            {
                UE_LOG(LogTemp,Error,TEXT("N01 missing configured Role.Resident for %s"),Setting);
                return false;
            }
        }
    }
    for (const auto& Point : ServicePoints) if (!Point.IsValid()) return false;
    if (!Start || !Lens || !Sky || !Sun || !Paper || PrintId.IsNone()) return false;
    FManorNavigation::BindFloor(GetWorld(),Floor);
    MorningYaw=Sun->GetComponentRotation().Yaw;
    KeyLux=Sun->Intensity;
    AmbientScale=Sky->Intensity;
    bAutoManageActiveCameraTarget=false;
    if (!SurveyPawn)
    {
        for (const auto* Setting : {TEXT("KeeperClass"),TEXT("KeeperBodyMesh"),TEXT("KeeperAnimClass")})
        {
            FString Expected;
            if (GConfig->GetString(TEXT("Pineveil.N01"),Setting,Expected,GGameIni) && !Expected.IsEmpty())
                return false;
        }
        SurveyPawn=GetWorld()->SpawnActor<ACharacter>(Start->GetActorLocation(),Start->GetActorRotation());
    }
    if (!SurveyPawn || (Housemate.IsValid() && SurveyPawn->ActorHasTag(TEXT("Role.Keeper")) &&
        (SurveyPawn->Tags[1]==HousemateId ||
         SurveyPawn->GetMesh()->GetSkeletalMeshAsset()==Housemate->GetMesh()->GetSkeletalMeshAsset()))) return false;
    if (!Carry.Bind(*SurveyPawn)) return false;
    Son=GetWorld()->SpawnActor<ASkeletalMeshActor>();
    const auto* Pantry=ServicePoints[Manor::Service::Store].Get();
    FActorSpawnParameters Params;
    // Spawn at the swept anchor, then apply the same capsule used in the clearance test.
    Params.SpawnCollisionHandlingOverride=ESpawnActorCollisionHandlingMethod::AlwaysSpawn;
    const auto Origin=Pantry->GetActorLocation()+FVector(0,0,90);
    const auto Look=Pantry->GetActorForwardVector();
    ResidentRecall.Site={{float(Origin.X),float(Origin.Y)},{float(Look.X),float(Look.Y)}};
    HousemateRecall.Site=ResidentRecall.Site;
    if (Housemate.IsValid() && (FVector::Dist2D(HousemateStart.GetLocation(),Origin)<40 ||
        FVector::Dist2D(HousemateStart.GetLocation(),SurveyPawn->GetActorLocation())<40)) return false;
    SurveyResident=GetWorld()->SpawnActor<ACharacter>(Origin,Pantry->GetActorRotation(),Params);
    Father=GetWorld()->SpawnActor<ASkeletalMeshActor>();
    if (!SurveyPawn || !SurveyResident || !Son || !Father) return false;
    // These imported beds and counters have convex hulls across open
    // floor. Keep both body sizes, test their sweeps against actual surfaces.
    for (auto* Person : {SurveyPawn.Get(),SurveyResident.Get()})
    {
        auto* Capsule=Person->GetCapsuleComponent();
        Capsule->SetCapsuleSize(20,88);
        Capsule->bTraceComplexOnMove=true;
        Capsule->SetCollisionResponseToChannel(ECC_Visibility,ECR_Block);
        Person->GetCharacterMovement()->MaxStepHeight=20;
        Person->GetCharacterMovement()->bCanWalkOffLedges=false;
    }
    auto* Walk=SurveyResident->GetCharacterMovement();
    Walk->bRunPhysicsWithNoController=true;
    Walk->MaxWalkSpeed=Manor::Session::ResidentPace;
    Walk->SetMovementMode(MOVE_Walking);
    Game.Father.Feet={float(Origin.X),float(Origin.Y)};
    Game.Rest=Manor::Service::Duration[0];
    if (!BindTablePreview()) return false;
    auto* Motion=SurveyPawn->GetCharacterMovement();
    Motion->MaxWalkSpeed=160;
    Possess(SurveyPawn);
    Lens->GetRootComponent()->SetMobility(EComponentMobility::Movable);
    SetViewTarget(Lens);
    const auto Entry=SurveyPawn->GetActorLocation();
    Focus=FVector2D(Entry.X,Entry.Y);
    Game.Player.Feet={float(Entry.X),float(Entry.Y)};
    Game.Playing=true;
    BeginYard();
    if (DuplicateSoil || !Garden.Bind(Soil,Faces))
        UE_LOG(LogTemp,Warning,TEXT("N01 local film unavailable: using original continuous dry ground"));
    else Garden.Restore(&Yard.GetValue(),{});
    if (!Coop || DuplicateCoop || !Pen.Bind(*Coop))
    {
        UE_LOG(LogTemp,Warning,TEXT("N01 poultry interaction unavailable: missing, duplicate or incomplete station"));
    }
    else Pen.Refresh(&Yard.GetValue(),WorldSeed,true);
    if (Plantings.Num()==1 && Crops.Bind(*Plantings[0],PlayerBody(),Pen.Installed()?Coop:nullptr))
        Crops.Update(Game,Yard.GetValue());
    else if (!Plantings.IsEmpty())
    {
        UE_LOG(LogTemp,Error,TEXT("N01 rejected incomplete or duplicate crop equipment"));
        for (AActor* Invalid : Plantings)
        {
            Invalid->SetActorEnableCollision(false);
            Invalid->SetActorHiddenInGame(true);
        }
    }
    ResetLens();
    Aim(0);
    UpdateResident(0);
    SurveyPose();
    SurveyView();
    return true;
}

void APineveilController::SurveyInput(float Dt)
{
    auto Press=[this](FKey Key){ return WasInputKeyJustPressed(Key); };
    const bool Interrupted=Press(EKeys::Escape) || Press(EKeys::F9) || Press(EKeys::C) ||
        Press(EKeys::E) || Press(EKeys::LeftMouseButton) || IsInputKeyDown(EKeys::W) ||
        IsInputKeyDown(EKeys::A) || IsInputKeyDown(EKeys::S) || IsInputKeyDown(EKeys::D);
    if (Interrupted && Carry.Busy())
    {
        Carry.Cancel();
        PendingSlot=nullptr;
        if (Press(EKeys::Escape)) return;
    }
    if (PendingSlot)
    {
        if (Carry.Regripped(*SurveyPawn,Dt)) SurveyCheckpoint(true);
        if (!Carry.Busy()) PendingSlot=nullptr;
        return;
    }
    const FVector P=SurveyPawn->GetActorLocation();
    const auto Previous=Game.Player.Facing;
    PlayerMotion.Track(Game.Player,{float(P.X),float(P.Y)},SurveyPawn->GetVelocity().IsNearlyZero(),Dt);
    if (SurveyPawn->ActorHasTag(TEXT("Role.Keeper")))
    {
        // A direction key can reverse instantly. Keep the wrists on the
        // character's turning arc rather than sweeping straight through its chest.
        if (Carry.HeldActor(Game))
        {
            const auto From=FVector(Previous.X,Previous.Y,0).Rotation();
            const auto To=FVector(Game.Player.Facing.X,Game.Player.Facing.Y,0).Rotation();
            const auto Speed=SurveyPawn->GetCharacterMovement()->RotationRate.Yaw;
            const auto Face=FMath::RInterpConstantTo(From,To,Dt,Speed>0 ? float(Speed) : 360.f).Vector();
            Game.Player.Facing={float(Face.X),float(Face.Y)};
        }
        SurveyPawn->SetActorRotation(FVector(Game.Player.Facing.X,Game.Player.Facing.Y,0).Rotation());
    }
    const bool ClearPath=Carry.Advance(*SurveyPawn,Game,Dt);
    if (!ClearPath) PlayerMotion={};
    UpdateResident(Dt);
    if (Yard.IsSet()) Garden.SampleFeet(*SurveyPawn,*SurveyResident,Yard.GetValue(),WorldSeed);
    SurveyPose();
    if (!Pen.Id.IsNone() && Yard.IsSet()) Pen.Refresh(&Yard.GetValue(),WorldSeed);
    if (Yard.IsSet()) Crops.Update(Game,Yard.GetValue());
    float X=0,Y=0;
    int32 W=0,H=0;
    GetViewportSize(W,H);
    const bool Cursor=GetMousePosition(X,Y);
    const float Scale=FMath::Max(.5f,FMath::Min(W/1600.f,H/900.f));
    if (ReadPaper({X,Y},Cursor,W,H,Scale))
    {
        Pen.Work.Cancel();
        Crops.Cancel();
        WalkTo.Reset();
        return;
    }
    if (!IsInputKeyDown(EKeys::LeftMouseButton) || Press(EKeys::Escape) ||
        Press(EKeys::F9) || Press(EKeys::C) || Press(EKeys::T) || Press(EKeys::E) ||
        Press(EKeys::LeftMouseButton)) { Pen.Work.Cancel(); Crops.Cancel(); }
    if (Press(EKeys::Escape))
    {
        if (Game.Watching) { WatchResident(nullptr); return; }
        UGameplayStatics::OpenLevel(this,TEXT("/Game/Pineveil/Daily/Dusk"));
        return;
    }
    const bool OverStats=Cursor && (Manor::MeterBar(float(W),Scale).Hit(X,Y)>=0 ||
        (X>=20*Scale && X<=338*Scale && Y>=20*Scale && Y<=62*Scale));
    if (Press(EKeys::F9)) { SurveyCheckpoint(true); return; }
    const FVector2D Pixel(X,Y);
    const FVector2D Stick=(Pixel-FVector2D(115*Scale,H-115*Scale))/Scale;
    const bool Mouse=Cursor && !OverStats && Press(EKeys::LeftMouseButton);
    if (Mouse) OnStick=Stick.Size()<=80;
    else if (!Cursor || !IsInputKeyDown(EKeys::LeftMouseButton)) OnStick=false;
    const bool CanPick=Cursor && !OverStats && !OnStick && Stick.Size()>80;
    if (Press(EKeys::O) && !(Mouse && !OnStick))
        WatchResident(Game.Watching ? nullptr : ResidentTarget(CanPick));
    // A simultaneous click or watch toggle changes focus, never call the previous target.
    if (Press(EKeys::T) && !Press(EKeys::O) && !Press(EKeys::LeftMouseButton))
    {
        if (auto* Person=ResidentTarget(CanPick))
        {
            auto& Memory=Person==Housemate.Get() ? HousemateRecall : ResidentRecall;
            Memory.Call(SurveyTime(),CanCallResident(*Person));
        }
    }
    if (Press(EKeys::Q)) DesiredOrbit-=45;
    if (Press(EKeys::R)) DesiredOrbit+=45;
    if (Press(EKeys::Home)) ResetLens();
    const int Wheel=OverStats ? 0 : int(Press(EKeys::MouseScrollUp))-int(Press(EKeys::MouseScrollDown));
    Zoom=FMath::Clamp(Zoom*FMath::Pow(1.16f,float(Wheel)),.65f,8.f);
    if (WashUser.Get()==SurveyPawn.Get() && (Mouse || Press(EKeys::E) || Press(EKeys::C))) EndWash(false);
    FVector2D At;
    if (Press(EKeys::C) || (Mouse && !OnStick && CareAt(At,Scale) && (At-Pixel).Size()<=20*Scale))
    {
        if (Game.Home.Helping) Game.Home.CancelCare();
        else if (Game.Home.BeginCare(SurveyCanCare())) WalkTo.Reset();
    }
    else if ((Mouse && !OnStick) || Press(EKeys::E))
    {
        SurveyInteract(Mouse);
        SurveyPose();
    }
    // Capture the final focus for this input frame, including a click and F5 together.
    if (Press(EKeys::F5)) SurveyCheckpoint(false);
    FVector Step(int(IsInputKeyDown(EKeys::D))-int(IsInputKeyDown(EKeys::A)),
        int(IsInputKeyDown(EKeys::S))-int(IsInputKeyDown(EKeys::W)),0);
    if (OnStick && Stick.Size()>10) Step=FVector(Stick.X,Stick.Y,0);
    Step=FRotator(0,Orbit,0).RotateVector(Step);
    if (!Step.IsNearlyZero())
    {
        if (WashUser.Get()==SurveyPawn.Get()) EndWash(false);
        WalkTo.Reset();
    }
    const bool UsingFixture=WashUser.Get()==SurveyPawn.Get();
    if (WalkTo.IsSet())
    {
        const auto Near=UsingFixture ? Manor::Service::Reach : 12.;
        if (FVector::Dist2D(WalkTo.GetValue(),P)<Near) WalkTo.Reset();
        else Step=ClickRoute.Direction(*SurveyPawn,WalkTo.GetValue(),Dt);
    }
    if (UsingFixture && Dt>0)
    {
        UseWash(*SurveyPawn,Dt);
        if (!WalkTo.IsSet()) Step=FVector::ZeroVector;
    }
    if (!WalkTo.IsSet()) ClickRoute.Cancel();
    if (Game.Home.Helping && (!Step.IsNearlyZero() || Game.Holding() || !SurveyVisible))
        Game.Home.CancelCare();
    if (!Cursor || OverStats || OnStick || !Step.IsNearlyZero() || WalkTo.IsSet() || !Yard.IsSet() ||
        !IsInputKeyDown(EKeys::LeftMouseButton)) { Pen.Work.Cancel(); Crops.Cancel(); }
    else if (Pen.Work.Intent!=Manor::PenUse::None) Pen.Hold(*SurveyPawn,Game,Yard.GetValue(),WorldSeed);
    else Crops.Hold(*SurveyPawn,Game,Yard.GetValue());
    const float Pace=WalkTo.IsSet() ? FMath::Min(1.f,float(Step.Size2D())/
        (SurveyPawn->GetCharacterMovement()->MaxWalkSpeed*FMath::Max(.01f,Dt))) : 1.f;
    if (!Step.IsNearlyZero()) Carry.Cancel();
    if (ClearPath) SurveyPawn->AddMovementInput(Step.GetSafeNormal(),Pace);
    else WalkTo.Reset();
    Aim(Dt);
    SurveyView();
}
