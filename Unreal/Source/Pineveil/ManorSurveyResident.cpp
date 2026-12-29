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
    const int Contact=SurveyStation();

    // A blocked capsule never arrives by timeout. Reading a page or watching
    // changes the player's view only, not the resident's opportunity to work.
    const bool Together=Game.Home.Helping && SurveyPawn->GetCharacterMovement()->IsMovingOnGround() &&
        SurveySight(70) && SurveySight(0);
    Routine::Advance(Game,Seconds,Contact,Together);
    SettleYard();
    if (Contact==INDEX_NONE)
    {
        Walk->StopMovementImmediately();
        return;
    }
    const int Goal=Routine::Goal(Game);
    if (Contact==Goal)
    {
        Walk->StopMovementImmediately();
        const auto Look=ServicePoints[Goal]->GetActorForwardVector();
        Body.Facing={float(Look.X),float(Look.Y)};
        return;
    }

    const auto Position=[this](int I){ return ServicePoints[I]->GetActorLocation(); };
    // The dining service point is the common aisle between the two wings.
    // Traverse the same bidirectionally swept legs even if a meal interrupts work.
    const auto Corner=Position(Routine::Serve);
    const auto GuestSide=(Position(Routine::Pause)-Corner).GetSafeNormal2D();
    const double Along=FVector::DotProduct(Now-Corner,GuestSide);
    const bool Transfer=(Goal==Routine::Pause && Along<0) ||
        (Goal!=Routine::Pause && Goal!=Routine::Serve && Along>0);
    const auto To=(Transfer && FVector::Dist2D(Now,Corner)>Routine::Reach) ? Corner : Position(Goal);
    const auto Gap=To-Now;
    Walk->MaxWalkSpeed=FMath::Min(Manor::Session::ResidentPace,float(Gap.Size2D())/FMath::Max(.1f,Seconds));
    SurveyResident->AddMovementInput(Gap.GetSafeNormal2D(),1.f,true);
}
