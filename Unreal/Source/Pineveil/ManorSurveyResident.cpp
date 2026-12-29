#include "PineveilPlay.h"
#include "ManorService.h"
#include "Animation/AnimInstance.h"
#include "Components/CapsuleComponent.h"
#include "Components/SkeletalMeshComponent.h"
#include "Engine/SkeletalMesh.h"
#include "Misc/ConfigCacheIni.h"
#include "GameFramework/Character.h"
#include "GameFramework/CharacterMovementComponent.h"

ACharacter* APineveilController::SurveyCharacter(AActor& Actor,const FString& Role) const
{
    auto* Person=Cast<ACharacter>(&Actor);
    FString Key,ClassPath,BodyPath,AnimationPath;
    const auto ProjectAsset=[](const FString& Path)
    {
        return Path.StartsWith(TEXT("/Game/")) && !Path.Contains(TEXT("/Developers/")) &&
            !Path.Contains(TEXT("/Preview/"));
    };
    if (!Person || Actor.Tags.Num()<3 || Person->GetController() ||
        !GConfig->GetString(TEXT("Pineveil.N01"),*(Role+TEXT("Id")),Key,GGameIni) || Key.IsEmpty() ||
        !GConfig->GetString(TEXT("Pineveil.N01"),*(Role+TEXT("Class")),ClassPath,GGameIni) ||
        !GConfig->GetString(TEXT("Pineveil.N01"),*(Role+TEXT("BodyMesh")),BodyPath,GGameIni) ||
        !GConfig->GetString(TEXT("Pineveil.N01"),*(Role+TEXT("AnimClass")),AnimationPath,GGameIni) ||
        ClassPath.IsEmpty() || !ProjectAsset(ClassPath) || !ProjectAsset(BodyPath) || !ProjectAsset(AnimationPath) ||
        Person->GetClass()==ACharacter::StaticClass() || Actor.Tags[1].IsNone() ||
        Person->GetClass()->GetPathName()!=ClassPath || Actor.Tags[1]!=FName(*Key) ||
        !Actor.GetActorScale3D().Equals(FVector::OneVector) || Actor.IsHidden() ||
        !Actor.GetActorEnableCollision()) return nullptr;
    if (Role==TEXT("Keeper"))
    {
        const auto Folder=TEXT("/Game/Pineveil/Optimized/")+Key+TEXT("/");
        if (!ClassPath.StartsWith(Folder) || !BodyPath.StartsWith(Folder)) return nullptr;
    }
    auto* Mesh=Person->GetMesh();
    auto* Shape=Person->GetCapsuleComponent();
    auto* Walk=Person->GetCharacterMovement();
    // The current Recast data and save support queries cover this profile only.
    // Never stretch a body or shrink its collision to admit a different rig.
    if (!Walk || !Mesh || !Mesh->IsVisible() || !Mesh->GetSkeletalMeshAsset() ||
        Mesh->GetSkeletalMeshAsset()->GetPathName()!=BodyPath || !Mesh->GetAnimInstance() ||
        Mesh->GetAnimInstance()->GetClass()->GetPathName()!=AnimationPath ||
        !Shape || !Shape->IsQueryCollisionEnabled() ||
        !FMath::IsNearlyEqual(Shape->GetScaledCapsuleRadius(),20.f) ||
        !FMath::IsNearlyEqual(Shape->GetScaledCapsuleHalfHeight(),88.f) ||
        Shape->GetCollisionResponseToChannel(ECC_Pawn)!=ECR_Block) return nullptr;
    Shape->bTraceComplexOnMove=true;
    Shape->SetCollisionResponseToChannel(ECC_Visibility,ECR_Block);
    Walk->bRunPhysicsWithNoController=true;
    Walk->bCanWalkOffLedges=false;
    Walk->MaxStepHeight=20;
    Walk->SetMovementMode(MOVE_Walking);
    return Person;
}

bool APineveilController::BindHousemate(AActor& Actor)
{
    if (!HousemateId.IsNone()) return false;
    auto* Person=SurveyCharacter(Actor,TEXT("Housemate"));
    if (!Person) return false;
    Housemate=Person;
    HousemateMotion={};
    HousemateId=Actor.Tags[1];
    HousemateStart=Actor.GetActorTransform();
    const FVector At=Actor.GetActorLocation(), Face=Actor.GetActorForwardVector();
    HousemateBody={{float(At.X),float(At.Y)},Manor::Point{float(Face.X),float(Face.Y)}.Unit()};
    return true;
}

int APineveilController::SurveyStation(const ACharacter& Person) const
{
    using Routine=Manor::Service;
    const auto* Walk=Person.GetCharacterMovement();
    const FVector Now=Person.GetActorLocation();
    int Contact=Routine::Count;
    for (int I=0; I<ServicePoints.Num(); ++I)
    {
        auto* Station=ServicePoints[I].Get();
        if (!Station || !Station->GetAttachParentActor()) return INDEX_NONE;
        const auto Where=Station->GetActorLocation();
        if (Walk->IsMovingOnGround() && FVector::Dist2D(Now,Where)<=Routine::Reach &&
            FMath::Abs(Now.Z-Where.Z-90)<5) Contact=I;
    }
    return Contact;
}

bool APineveilController::SurveyCanCare() const
{
    return (!Game.Watching || WatchTarget.Get()==SurveyResident.Get()) &&
        WashUser.Get()!=SurveyResident.Get() && SurveyVisible && Game.Home.CanHelp() &&
        SurveyPawn->GetCharacterMovement()->IsMovingOnGround() &&
        Manor::Service::CareContact(Game,SurveyStation(*SurveyResident),true) && SurveySight(0);
}

int APineveilController::CheckStation(ACharacter& Person,float Seconds,bool Listening)
{
    using Routine=Manor::Service;
    const bool Other=&Person==Housemate.Get();
    auto& Body=Other ? HousemateBody : Game.Father;
    const FVector Now=Person.GetActorLocation();
    auto& Motion=Other ? HousemateMotion : ResidentMotion;
    Motion.Track(Body,{float(Now.X),float(Now.Y)},Person.GetVelocity().IsNearlyZero(),Seconds);
    if (WashUser.Get()==&Person) return Routine::Count;
    int Contact=SurveyStation(Person);
    if (Contact!=INDEX_NONE)
    {
        const int Goal=Other ? Routine::Goal(HousemateShift,HousemateShift.Stop) : Routine::Goal(Game);
        const bool Checking=Goal==Routine::Store && AtSupplySite(Person);
        const bool Found=NoticeSupply(Person,Seconds,Checking && !Listening);
        if (Contact==Routine::Store || Listening) Contact=Routine::Count;
        if (Found) Contact=Routine::Store;
    }
    return Contact;
}

void APineveilController::UpdateResident(float Seconds)
{
    using Routine=Manor::Service;
    if (Seconds<=0) return;
    auto* Other=Housemate.Get();
    const double Now=SurveyTime();
    const bool Listening=ResidentRecall.Listening(Now,
        ResidentRecall.AttendUntil>Now && CanCallResident(*SurveyResident));
    const bool OtherListening=Other && HousemateRecall.Listening(Now,
        HousemateRecall.AttendUntil>Now && CanCallResident(*Other));
    PlanWash();
    const int Contact=CheckStation(*SurveyResident,Seconds,Listening);
    const int Second=Other ? CheckStation(*Other,Seconds,OtherListening) : INDEX_NONE;
    const bool Together=Game.Home.Helping && SurveyPawn->GetCharacterMovement()->IsMovingOnGround() &&
        SurveySight(70) && SurveySight(0);
    Routine::Attendance People[]={{Game.Home,Game.Stop,Game.Rest,Contact},{HousemateShift,HousemateShift.Stop,HousemateShift.Rest,Second}};
    if (!Routine::AdvanceGroup(Game,Seconds,People,Other ? 2 : 1,Together)) return;
    SettleYard();
    WalkResident(*SurveyResident,Seconds,Contact,Listening);
    if (Other)
    {
        WalkResident(*Other,Seconds,Second,OtherListening);
        const auto Facing=HousemateBody.Facing;
        const auto Turn=FVector(Facing.X,Facing.Y,0).Rotation();
        if (!Other->GetActorRotation().Equals(Turn,.05)) Other->SetActorRotation(Turn);
    }
}

void APineveilController::WalkResident(ACharacter& Person,float Seconds,int Contact,bool Listening)
{
    using Routine=Manor::Service;
    const bool Other=&Person==Housemate.Get();
    auto& Body=Other ? HousemateBody : Game.Father;
    auto& Route=Other ? HousemateRoute : ResidentRoute;
    auto* Walk=Person.GetCharacterMovement();
    if (WashUser.Get()==&Person) return UseWash(Person,Seconds);
    if (Contact==INDEX_NONE)
    {
        Route.Cancel();
        Walk->StopMovementImmediately();
        return;
    }
    const int Goal=Other ? Routine::Goal(HousemateShift,HousemateShift.Stop) : Routine::Goal(Game);
    if (Listening && (Other ? HousemateShift.Task : Game.Home.Task)==Manor::Occupation::Errand)
    {
        Walk->StopMovementImmediately();
        Body.Facing=(Game.Player.Feet-Body.Feet).Unit();
        return;
    }
    if (Goal==Routine::Store && AtSupplySite(Person))
    {
        Route.Cancel();
        Walk->StopMovementImmediately();
        Body.Facing=(Other ? HousemateRecall : ResidentRecall).Site.Look;
        return;
    }
    if (Contact==Goal)
    {
        Route.Cancel();
        Walk->StopMovementImmediately();
        const auto Look=ServicePoints[Goal]->GetActorForwardVector();
        Body.Facing={float(Look.X),float(Look.Y)};
        return;
    }

    const auto Destination=Goal==Routine::Store ? SupplySite(Person) : ServicePoints[Goal]->GetActorLocation();
    // Yield a single occupied workstation. Retry only when the occupant moves.
    auto* Peer=Other ? SurveyResident.Get() : Housemate.Get();
    if (Peer && Goal==(Other ? Routine::Goal(Game) : Routine::Goal(HousemateShift,HousemateShift.Stop)) &&
        FVector::Dist2D(Peer->GetActorLocation(),Destination)<=Routine::Reach)
    {
        Route.Cancel();
        Walk->StopMovementImmediately();
        return;
    }
    ApproachStation(Person,Route,Destination,Seconds);
}

void APineveilController::ApproachStation(ACharacter& Person,FManorNavigation& Route,const FVector& Destination,float Seconds)
{
    auto* Walk=Person.GetCharacterMovement();
    const auto Gap=Route.Direction(Person,Destination,Seconds);
    if (Gap.IsNearlyZero()) { Walk->StopMovementImmediately(); return; }
    Walk->MaxWalkSpeed=FMath::Min(Manor::Session::ResidentPace,float(Gap.Size2D())/FMath::Max(.1f,Seconds));
    Person.AddMovementInput(Gap.GetSafeNormal2D(),1.f,true);
}
