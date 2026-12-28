#include "PineveilPlay.h"
#include "ManorSurveySave.h"
#include "Animation/AnimSequence.h"
#include "Animation/SkeletalMeshActor.h"
#include "Camera/CameraActor.h"
#include "Components/CapsuleComponent.h"
#include "Components/SkeletalMeshComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/SkeletalMesh.h"
#include "Engine/World.h"
#include "EngineUtils.h"
#include "GameFramework/Character.h"
#include "GameFramework/CharacterMovementComponent.h"
#include "GameFramework/PlayerStart.h"
#include "Kismet/GameplayStatics.h"
#include "CollisionQueryParams.h"
#include "Components/SceneComponent.h"
#include "Misc/CommandLine.h"

namespace
{
const FName SurveyEdition(TEXT("PV-01.N01.R2"));
}

bool APineveilController::BindSurvey()
{
    APlayerStart* Start=nullptr;
    for (TActorIterator<AActor> It(GetWorld()); It; ++It)
    {
        auto* A=*It;
        if (!A->ActorHasTag(TEXT("N01")) || A->Tags.Num()<3) continue;
        if (A->ActorHasTag(TEXT("Role.View"))) Lens=Cast<ACameraActor>(A);
        if (A->ActorHasTag(TEXT("Role.Entry"))) Start=Cast<APlayerStart>(A);
        const FName Id=A->Tags[1];
        if (Id.ToString().EndsWith(TEXT(".packet")))
        {
            Paper=A->FindComponentByClass<UStaticMeshComponent>();
            if (!Paper) return false;
            PrintId=Id;
            Paper->SetMobility(EComponentMobility::Movable);
            Paper->SetCollisionEnabled(ECollisionEnabled::NoCollision);
        }
        else if (!A->ActorHasTag(TEXT("Role.Leaf")) && !A->ActorHasTag(TEXT("Role.Seat"))) continue;
        if (Fixtures.Contains(Id)) return false;
        Fixtures.Add(Id,A);
        AtRest.Add(Id,A->GetActorTransform());
    }
    if (!Start || !Lens || !Paper || PrintId.IsNone()) return false;
    auto* Body=LoadObject<USkeletalMesh>(nullptr,
        TEXT("/Game/Pineveil/Preview/Table_9106952c0a25/Table/SkeletalMeshes/Table.Table"));
    auto* Clip=LoadObject<UAnimSequence>(nullptr,
        TEXT("/Game/Pineveil/Preview/Table_9106952c0a25/Table/SkeletalMeshes/Table_Anim.Table_Anim"));
    if (!Body || !Clip) return false;
    bAutoManageActiveCameraTarget=false;
    SurveyPawn=GetWorld()->SpawnActor<ACharacter>(Start->GetActorLocation(),Start->GetActorRotation());
    Son=GetWorld()->SpawnActor<ASkeletalMeshActor>();
    if (!SurveyPawn || !Son) return false;
    SurveyPawn->GetCapsuleComponent()->SetCapsuleSize(20,88);
    auto* Motion=SurveyPawn->GetCharacterMovement();
    Motion->MaxWalkSpeed=160;
    Motion->MaxStepHeight=20;
    Possess(SurveyPawn);
    Son->GetSkeletalMeshComponent()->SetSkeletalMeshAsset(Body);
    Son->SetActorScale3D(FVector(.88));
    PrepareSurveyBody(Clip);
    Lens->GetRootComponent()->SetMobility(EComponentMobility::Movable);
    SetViewTarget(Lens);
    const auto Entry=SurveyPawn->GetActorLocation();
    Focus=FVector2D(Entry.X,Entry.Y);
    Game.Player.Feet={float(Entry.X),float(Entry.Y)};
    Game.Playing=true;
    ResetLens();
    Aim(0);
    SurveyPose(Entry.Z-88);
    return true;
}

void APineveilController::SurveyInput(float Dt)
{
    const FVector P=SurveyPawn->GetActorLocation();
    auto& Actor=Game.Player;
    Actor.Moving=false;
    Actor.Move({float(P.X)-Actor.Feet.X,float(P.Y)-Actor.Feet.Y});
    SurveyPose(P.Z-SurveyPawn->GetCapsuleComponent()->GetScaledCapsuleHalfHeight());
    if (Game.CanReadPlan()) ShowPlan();
    float X=0,Y=0;
    int32 W=0,H=0;
    GetViewportSize(W,H);
    const bool Cursor=GetMousePosition(X,Y);
    if (ReadPaper({X,Y},Cursor,W,H,FMath::Max(.5f,FMath::Min(W/1600.f,H/900.f))))
    {
        WalkTo.Reset();
        return;
    }
    auto Press=[this](FKey Key){ return WasInputKeyJustPressed(Key); };
    if (Press(EKeys::Escape))
    {
        UGameplayStatics::OpenLevel(this,TEXT("/Game/Pineveil/Daily/Dusk"));
        return;
    }
    if (Press(EKeys::F5)) SurveyCheckpoint(false);
    if (Press(EKeys::F9)) { SurveyCheckpoint(true); return; }
    if (Press(EKeys::Q)) DesiredOrbit-=45;
    if (Press(EKeys::R)) DesiredOrbit+=45;
    if (Press(EKeys::Home)) ResetLens();
    const int Wheel=int(Press(EKeys::MouseScrollUp))-int(Press(EKeys::MouseScrollDown));
    Zoom=FMath::Clamp(Zoom*FMath::Pow(1.16f,float(Wheel)),.65f,8.f);
    const bool Mouse=Cursor && Press(EKeys::LeftMouseButton);
    if (Mouse || Press(EKeys::E)) SurveyInteract(Mouse);
    FVector Step(int(IsInputKeyDown(EKeys::D))-int(IsInputKeyDown(EKeys::A)),
        int(IsInputKeyDown(EKeys::S))-int(IsInputKeyDown(EKeys::W)),0);
    Step=FRotator(0,Orbit,0).RotateVector(Step);
    if (!Step.IsNearlyZero()) WalkTo.Reset();
    if (WalkTo.IsSet())
    {
        Step=WalkTo.GetValue()-P;
        Step.Z=0;
        if (Step.Size()<12) { WalkTo.Reset(); Step=FVector::ZeroVector; }
    }
    SurveyPawn->AddMovementInput(Step.GetSafeNormal());
    Aim(Dt);
    SurveyView();
}

void APineveilController::SurveyCheckpoint(bool Read)
{
    const FString Name=FParse::Param(FCommandLine::Get(),TEXT("PineveilCheck")) ?
        TEXT("Pineveil_N01_QA") : TEXT("Pineveil_N01_PC");
    if (!Read)
    {
        if (!SurveyPawn->GetCharacterMovement()->IsMovingOnGround()) return;
        FHitResult Floor;
        const FVector Here=SurveyPawn->GetActorLocation();
        if (!GetWorld()->LineTraceSingleByChannel(Floor,Here,Here-FVector(0,0,98),ECC_Visibility)
            || Floor.Distance<85) return;
        auto* Record=NewObject<UManorSurveySave>();
        Record->Edition=SurveyEdition;
        Record->Position=SurveyPawn->GetActorLocation();
        Record->Facing={Game.Player.Facing.X,Game.Player.Facing.Y};
        Record->bHeld=Game.CanReadPlan();
        for (const auto& Pair : Fixtures)
            if (Pair.Key!=PrintId && Pair.Value.IsValid() &&
                !Pair.Value->GetActorTransform().Equals(AtRest.FindChecked(Pair.Key),.01))
                Record->Adjusted.Add(Pair.Key);
        if (!UGameplayStatics::SaveGameToSlot(Record,Name,0))
            UE_LOG(LogTemp,Error,TEXT("N01 save failed"));
        return;
    }
    auto* Record=Cast<UManorSurveySave>(UGameplayStatics::LoadGameFromSlot(Name,0));
    if (!Record || Record->Edition!=SurveyEdition || Record->Position.ContainsNaN() ||
        Record->Facing.ContainsNaN() || !FMath::IsNearlyEqual(Record->Facing.SizeSquared(),1.,.001)) return;
    for (FName Id : Record->Adjusted)
        if (Id==PrintId || !Fixtures.Contains(Id)) return;
    FHitResult Support;
    const FVector At=Record->Position;
    if (!GetWorld()->LineTraceSingleByChannel(Support,At,At-FVector(0,0,98),ECC_Visibility)
        || Support.Distance<85) return;
    WalkTo.Reset();
    SurveyPawn->GetCharacterMovement()->StopMovementImmediately();
    for (const auto& Pair : Fixtures)
        if (Pair.Key!=PrintId) AdjustFixture(Pair.Key,Record->Adjusted.Contains(Pair.Key),true);
    SurveyPawn->SetActorLocation(At,false,nullptr,ETeleportType::TeleportPhysics);
    Game.Player={{float(At.X),float(At.Y)},{float(Record->Facing.X),float(Record->Facing.Y)}};
    Focus={At.X,At.Y};
    Game.Dishes.Items[Manor::Storage::Plan].Place=Record->bHeld?Manor::BowlPlace::Held:Manor::BowlPlace::Shelf;
    if (!Record->bHeld) Paper->GetOwner()->SetActorTransform(AtRest.FindChecked(PrintId));
    SurveyPose(At.Z-88);
    if (Record->bHeld) ShowPlan();
    Aim(0);
}
