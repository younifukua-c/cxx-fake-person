#pragma once
#include "ManorSession.h"
#include "Components/StaticMeshComponent.h"
#include "GameFramework/Character.h"
#include "GameFramework/CharacterMovementComponent.h"
#include "Engine/World.h"
#include "CollisionQueryParams.h"

// Used by both outdoor fixtures. Contact is with the actual selected
// component. No horizontal projection or guessed pose for a low target.
struct FManorWorkPoint
{
    TWeakObjectPtr<UStaticMeshComponent> Selected;
    FVector Start,Touch;
    FTransform Fixture;
    void Select(ACharacter& Player,UStaticMeshComponent& Part,FVector Where)
    {
        Selected=&Part;
        Touch=Where;
        Start=Player.GetActorLocation();
        Fixture=Part.GetComponentTransform();
    }

    static FVector ShoulderOf(ACharacter& Player,const Manor::Session& Game)
    {
        return Player.GetNavAgentLocation()+FVector(0,0,Game.PlayerFit.ShoulderZ);
    }

    bool Approach(ACharacter& Player,const Manor::Session& Game,const AActor* InHand) const
    {
        // Allow a low reach to begin. The fitted shoulder must pass the full
        // check in the contact frame before taking or releasing an object.
        return Contact(Player,Game,InHand,nullptr,true);
    }

    bool Contact(ACharacter& Player,const Manor::Session& Game,const AActor* InHand=nullptr,
        const FVector* Joint=nullptr,bool ApproachOnly=false) const
    {
        auto* Target=Selected.Get();
        if (!Target || !Target->GetStaticMesh() || !Target->IsQueryCollisionEnabled() || !Target->IsVisible() ||
            Target->bHiddenInGame || !Target->GetOwner() || Target->GetOwner()->IsHidden() ||
            !Target->GetComponentTransform().Equals(Fixture,.01) ||
            !Player.GetCharacterMovement()->IsMovingOnGround() ||
            !Player.GetVelocity().IsNearlyZero(1.) || !Player.GetActorLocation().Equals(Start,1.)) return false;
        const auto& Fit=Game.PlayerFit;
        const FVector Shoulder=Joint ? *Joint : ShoulderOf(Player,Game);
        const FVector Eye=Player.GetActorLocation()+FVector(0,0,70);
        FCollisionQueryParams Ray(SCENE_QUERY_STAT(ManorWorkPoint),true,&Player);
        if (InHand) Ray.AddIgnoredActor(InHand);
        auto AtControl=[&](const FVector& From)
        {
            FHitResult Hit;
            return Player.GetWorld()->LineTraceSingleByChannel(Hit,From,Touch+(Touch-From).GetSafeNormal()*2,
                ECC_Visibility,Ray) && Hit.GetComponent()==Target &&
                (!InHand || FVector::Dist(Hit.ImpactPoint,Touch)<=.5);
        };
        if (ApproachOnly) return Fit.CanReach(float(FVector::Dist2D(Shoulder,Touch)),Game.Day,
            Game.Home.Player.Fatigue) && AtControl(Eye);
        if (!Fit.CanReach(float(FVector::Dist(Shoulder,Touch)),Game.Day,Game.Home.Player.Fatigue) ||
            !AtControl(Eye) || !AtControl(Shoulder)) return false;
        return true;
    }
};
