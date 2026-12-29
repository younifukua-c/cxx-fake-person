#include "PineveilPlay.h"
#include "ManorService.h"
#include "GameFramework/Character.h"
#include "GameFramework/CharacterMovementComponent.h"

void APineveilController::UpdateResident(float Seconds)
{
    using Routine=Manor::Service;
    auto& Body=Game.Father;
    auto* Walk=SurveyResident->GetCharacterMovement();
    Body.Moving=false;
    const FVector Now=SurveyResident->GetActorLocation();
    Body.Move({float(Now.X)-Body.Feet.X,float(Now.Y)-Body.Feet.Y});
    int Contact=Routine::Count;
    for (int I=0; I<ServicePoints.Num(); ++I)
    {
        auto* Station=ServicePoints[I].Get();
        if (!Station || !Station->GetAttachParentActor())
        {
            Walk->StopMovementImmediately();
            return;
        }
        const auto Where=Station->GetActorLocation();
        if (Walk->IsMovingOnGround() && FVector::Dist2D(Now,Where)<=Routine::Reach &&
            FMath::Abs(Now.Z-Where.Z-90)<5) Contact=I;
    }

    // A blocked capsule never arrives by timeout. Reading a page or watching
    // changes the player's view only, not the resident's opportunity to work.
    Routine::Advance(Game,Seconds,Contact);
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
