#include "PineveilPlay.h"
#include "ManorService.h"
#include "Components/PrimitiveComponent.h"
#include "Components/StaticMeshComponent.h"
#include "GameFramework/Character.h"
#include "GameFramework/CharacterMovementComponent.h"
#include "Engine/World.h"
#include "CollisionQueryParams.h"

namespace
{
const FName ToiletMark(TEXT("wash.wc")),BasinMark(TEXT("wash.basin"));
const FName LowMark(TEXT("wash.min")),HighMark(TEXT("wash.max"));
constexpr double WashRetryMinutes=2;
}

// These bounds and the door ID come from the same wet zone as the two
// fixtures. Do not use the Dusk room coordinates or screen cutaway state.
bool APineveilController::RoomClear(const ACharacter& Person) const
{
    const auto* Low=WashMarks.FindRef(LowMark).Get();
    const auto* High=WashMarks.FindRef(HighMark).Get();
    if (!Low || !High || Low->Tags.Num()<4) return false;
    const auto A=Low->GetActorLocation(),B=High->GetActorLocation();
    const auto Inside=[&](const AActor* Who)
    {
        if (!Who) return false;
        const auto P=Who->GetActorLocation();
        return P.X>A.X && P.X<B.X && P.Y>A.Y && P.Y<B.Y;
    };
    auto* Leaf=Fixtures.FindRef(Low->Tags[3]).Get();
    const auto* Closed=AtRest.Find(Low->Tags[3]);
    if (!Leaf || !Closed || !Leaf->ActorHasTag(TEXT("Role.Leaf"))) return false;
    const bool Shut=Leaf->GetActorTransform().Equals(*Closed,.01);
    if (Shut && !Inside(&Person)) return false;
    for (const auto* Other : {SurveyPawn.Get(),SurveyResident.Get(),Housemate.Get()})
        if (Other!=&Person && Inside(Other)) return false;
    for (const auto Key : {ToiletMark,BasinMark})
    {
        auto* Mark=WashMarks.FindRef(Key).Get();
        const auto* Parent=Mark ? Mark->GetAttachParentActor() : nullptr;
        if (!Parent || !Inside(Mark) || Parent->IsHidden() ||
            !Parent->ActorHasTag(Key==ToiletMark ? TEXT("Role.WC") : TEXT("Role.Basin"))) return false;
    }
    return true;
}

// Door input and the wall cutaway can change visibility after UseWash.
// Derive the mask from the same visit, without blocking movement or traces.
const ACharacter* APineveilController::PrivateWashUser() const
{
    const auto& Visit=Game.Bath;
    if (!InSurvey() || !Visit.OnSite || !Visit.InUse() || Visit.AtSink()) return nullptr;
    const auto* Visitor=WashUser.Get();
    return Visitor!=SurveyPawn.Get() ? Visitor : nullptr;
}

void APineveilController::UpdateHiddenComponents(const FVector& ViewLocation,TSet<FPrimitiveComponentId>& HiddenPrimitives)
{
    Super::UpdateHiddenComponents(ViewLocation,HiddenPrimitives);
    if (!InSurvey()) return;
    // Only mask this view. Hiding the actor would fail the next sight query
    // even after the door opens. The first resident has a separate visual body.
    const auto Hide=[&](const ACharacter* Visitor)
    {
        if (!Visitor) return;
        const TInlineComponentArray<UPrimitiveComponent*> Parts(Visitor,true);
        for (const auto* Part : Parts)
            if (Part && Part->IsRegistered()) HiddenPrimitives.Add(Part->GetPrimitiveSceneId());
    };
    const auto* Private=PrivateWashUser();
    Hide(Private);
    if (!HousemateVisible && Housemate.Get()!=Private) Hide(Housemate.Get());
}

void APineveilController::EndWash(bool Blocked)
{
    if (WashUser.Get()==SurveyPawn.Get())
    {
        WalkTo.Reset();
        ClickRoute.Cancel();
    }
    WashUser.Reset();
    Game.Bath={};
    RetryWashAt=Blocked ? SurveyTime()+WashRetryMinutes : 0;
}

bool APineveilController::SelectWash(AActor& Selected)
{
    for (const auto Key : {ToiletMark,BasinMark})
    {
        auto* Mark=WashMarks.FindRef(Key).Get();
        if (!Mark || Mark->GetAttachParentActor()!=&Selected) continue;
        if (WashUser.IsValid() || Game.Holding() || Game.Home.Helping || !RoomClear(*SurveyPawn)) return true;
        ClickRoute.Cancel();
        WalkTo=Mark->GetActorLocation();
        WashUser=SurveyPawn.Get();
        Game.Bath={};
        Game.Bath.Available=Game.Bath.HasBasin=Game.Bath.ByPlayer=true;
        Game.Bath.Phase=Key==BasinMark ? Manor::VisitPhase::ToBasin : Manor::VisitPhase::Enter;
        RetryWashAt=0;
        return true;
    }
    return false;
}

void APineveilController::PlanWash()
{
    if (WashMarks.Num()!=4 || SurveyTime()<RetryWashAt) return;
    if (const auto* Current=WashUser.Get())
    {
        if (!RoomClear(*Current)) EndWash(true);
        return;
    }
    // Work and meal progress stay with the same person. Planning a visit
    // neither reserves food nor credits a meal.
    auto Priority=[&](const Manor::ResidentDay& Day)
    {
        const auto& N=Day.Resident;
        if (N.HandsSoiled) return 101.;
        if (Day.Done>0 || !N.NeedsToilet()) return 0.;
        return FMath::Max(N.Bladder,N.Bowel);
    };
    const double First=ResidentWashBlocked || Game.Home.Helping ||
        ResidentRecall.AttendUntil>SurveyTime() ? 0. : Priority(Game.Home);
    const double Second=Housemate.IsValid() && !HousemateWashBlocked &&
        HousemateRecall.AttendUntil<=SurveyTime() ? Priority(HousemateShift) : 0.;
    if (First<=0 && Second<=0) return;
    auto* Person=Second>First ? Housemate.Get() : SurveyResident.Get();
    if (!RoomClear(*Person))
    {
        if (!First || !Second) { EndWash(true); return; }
        Person=Second>First ? SurveyResident.Get() : Housemate.Get();
        if (!RoomClear(*Person)) { EndWash(true); return; }
    }
    WashUser=Person;
    auto& Visit=Game.Bath;
    Visit={};
    Visit.Available=Visit.HasBasin=true;
    const auto& N=Person==Housemate.Get() ? HousemateShift.Resident : Game.Home.Resident;
    Visit.Phase=N.HandsSoiled ? Manor::VisitPhase::ToBasin : Manor::VisitPhase::Enter;
}

void APineveilController::UseWash(ACharacter& Person,float Seconds)
{
    using Phase=Manor::VisitPhase;
    auto& Visit=Game.Bath;
    const bool Other=&Person==Housemate.Get();
    const bool KeeperInput=&Person==SurveyPawn.Get();
    auto& Route=KeeperInput ? ClickRoute : Other ? HousemateRoute : ResidentRoute;
    auto& Body=KeeperInput ? Game.Player : Other ? HousemateBody : Game.Father;
    auto& N=KeeperInput ? Game.Home.Player : Other ? HousemateShift.Resident : Game.Home.Resident;
    const bool Rinse=Visit.AtSink();
    auto* Mark=WashMarks.FindRef(Rinse ? BasinMark : ToiletMark).Get();
    auto* Walk=Person.GetCharacterMovement();
    const auto Interrupt=[&]()
    {
        Walk->StopMovementImmediately();
        Route.Cancel();
        EndWash(true);
    };
    if (!Mark || !Mark->GetAttachParentActor()) return Interrupt();
    if (KeeperInput && (Game.Home.Helping || Game.Holding())) return Interrupt();
    const auto Here=Person.GetNavAgentLocation(),Goal=Mark->GetActorLocation();
    if (!Walk->IsMovingOnGround() || FMath::Abs(Here.Z-Goal.Z)>5 ||
        FVector::Dist2D(Here,Goal)>Manor::Service::Reach)
    {
        if (Visit.InUse()) return Interrupt();
        if (KeeperInput)
        {
            if (!WalkTo.IsSet() || !WalkTo.GetValue().Equals(Goal,.1)) return Interrupt();
        }
        else ApproachStation(Person,Route,Goal,Seconds);
        // A pending Recast tile rebuild has its own wake-up. Only a fully
        // exhausted path waits for a real change to a door or movable seat.
        if (Route.Exhausted())
        {
            if (!KeeperInput) (Other ? HousemateWashBlocked : ResidentWashBlocked)=true;
            return Interrupt();
        }
        return;
    }
    Walk->StopMovementImmediately();
    Route.Cancel();
    const FVector Forward=Mark->GetActorForwardVector();
    Body.Facing={float(Forward.X),float(Forward.Y)};
    if (Body.Moving)
    {
        if (Visit.InUse()) Interrupt();
        return;
    }
    auto* Mesh=Mark->GetAttachParentActor()->FindComponentByClass<UStaticMeshComponent>();
    if (!Mesh || !Mesh->IsVisible() || !Mesh->IsQueryCollisionEnabled()) return Interrupt();
    const auto Centre=Mesh->Bounds.Origin;
    const auto Eye=Person.GetActorLocation()+FVector(0,0,70);
    FCollisionQueryParams Trace(SCENE_QUERY_STAT(WashContact),true,&Person);
    FHitResult Hit;
    // A fixture behind a wall or the wrong object in front cannot count.
    if (!GetWorld()->LineTraceSingleByChannel(Hit,Eye,Centre,ECC_Visibility,Trace) ||
        Hit.GetComponent()!=Mesh) return Interrupt();
    const auto& Fit=KeeperInput ? Game.PlayerFit : Other ? Manor::SecondFit : Game.ResidentFit;
    if (!Fit.CanReach(float(FVector::Dist2D(Here,Hit.ImpactPoint)),Game.Day,N.Fatigue)) return Interrupt();
    if (!Rinse)
    {
        for (const auto* Observer : {SurveyPawn.Get(),SurveyResident.Get(),Housemate.Get()})
        {
            if (!Observer || Observer==&Person) continue;
            Trace.ClearIgnoredActors();
            Trace.AddIgnoredActor(&Person);
            Trace.AddIgnoredActor(Observer);
            const FVector From=Observer->GetActorLocation()+FVector(0,0,70);
            if (!GetWorld()->LineTraceTestByChannel(From,Eye,ECC_Visibility,Trace)) return Interrupt();
        }
    }
    // Reuse the duration and bodily effects only. Recast and the capsule
    // control the whole approach. Never run the Dusk positional walker here.
    if (!Visit.InUse())
    {
        if (Rinse)
            Visit.RinseMinutes=Manor::Washroom::StationaryRinseSeconds*Manor::Session::MinutesPerSecond;
        Visit.OnSite=true;
        Visit.Phase=Rinse ? Phase::Rinse : N.LongVisit() ? Phase::Extended : Phase::Using;
        return;
    }
    Visit.Advance(Body,N,0,Seconds*Manor::Session::MinutesPerSecond);
    if (!Visit.Occupied())
    {
        if (!KeeperInput && N.HandsSoiled) Visit.Phase=Phase::ToBasin;
        else EndWash(false);
    }
}
