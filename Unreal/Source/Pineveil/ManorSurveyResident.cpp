#include "PineveilPlay.h"
#include "ManorService.h"
#include "GameFramework/Character.h"
#include "GameFramework/CharacterMovementComponent.h"

int APineveilController::SurveyStation() const
{
    using Routine=Manor::Service;
    const auto* Walk=SurveyResident->GetCharacterMovement();
    const FVector Now=SurveyResident->GetActorLocation();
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
    return SurveyVisible && Game.Home.CanHelp() && SurveyPawn->GetCharacterMovement()->IsMovingOnGround() &&
        Manor::Service::CareContact(Game,SurveyStation(),true) && SurveySight(0);
}

void APineveilController::UpdateResident(float Seconds)
{
    using Routine=Manor::Service;
    auto& Body=Game.Father;
    auto* Walk=SurveyResident->GetCharacterMovement();
    Body.Moving=false;
    const FVector Now=SurveyResident->GetActorLocation();
    Body.Move({float(Now.X)-Body.Feet.X,float(Now.Y)-Body.Feet.Y});
    int Contact=SurveyStation();
    const bool Listening=ResidentRecall.Listening(SurveyTime(),
        ResidentRecall.AttendUntil>SurveyTime() && CanCallResident());
    if (Contact!=INDEX_NONE)
    {
        const bool Checking=Routine::Goal(Game)==Routine::Store && AtSupplySite();
        const bool Found=NoticeSupply(Seconds,Checking && !Listening);
        if (Contact==Routine::Store || Listening) Contact=Routine::Count;
        if (Found) Contact=Routine::Store;
    }

    // A blocked capsule never arrives by timeout. Reading a page or watching
    // changes the player's view only, not the resident's opportunity to work.
    const bool Together=Game.Home.Helping && SurveyPawn->GetCharacterMovement()->IsMovingOnGround() &&
        SurveySight(70) && SurveySight(0);
    Routine::Advance(Game,Seconds,Contact,Together);
    SettleYard();
    if (Contact==INDEX_NONE)
    {
        ResidentRoute.Cancel();
        Walk->StopMovementImmediately();
        return;
    }
    const int Goal=Routine::Goal(Game);
    if (Listening && Game.Home.Task==Manor::Occupation::Errand)
    {
        Walk->StopMovementImmediately();
        Body.Facing=(Game.Player.Feet-Body.Feet).Unit();
        return;
    }
    if (Goal==Routine::Store && AtSupplySite())
    {
        ResidentRoute.Cancel();
        Walk->StopMovementImmediately();
        Body.Facing=ResidentRecall.Site.Look;
        return;
    }
    if (Contact==Goal)
    {
        ResidentRoute.Cancel();
        Walk->StopMovementImmediately();
        const auto Look=ServicePoints[Goal]->GetActorForwardVector();
        Body.Facing={float(Look.X),float(Look.Y)};
        return;
    }

    const auto Destination=Goal==Routine::Store ? SupplySite() : ServicePoints[Goal]->GetActorLocation();
    const auto Gap=ResidentRoute.Direction(*SurveyResident,Destination,Seconds);
    if (Gap.IsNearlyZero()) { Walk->StopMovementImmediately(); return; }
    Walk->MaxWalkSpeed=FMath::Min(Manor::Session::ResidentPace,float(Gap.Size2D())/FMath::Max(.1f,Seconds));
    SurveyResident->AddMovementInput(Gap.GetSafeNormal2D(),1.f,true);
}
