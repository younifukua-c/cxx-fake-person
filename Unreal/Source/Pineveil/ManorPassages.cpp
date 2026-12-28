#include "PineveilPlay.h"
#include "CollisionQueryParams.h"
#include "CollisionShape.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/World.h"

void APineveilController::BindPassages(AActor* Kitchen)
{
    using namespace Manor;
    // Both residents and manual input use level collision even without
    // baked Recast data. Character and door visuals are not nav geometry.
    Game.Map.Owner=this;
    Game.Map.FurnitureAt=[](const void* Owner,Point At)
    {
        const auto* PC=static_cast<const APineveilController*>(Owner);
        FHitResult Hit;
        const FVector Origin(At.X,At.Y,Washroom::HalfHeight+Entry::StepUp);
        const auto Shape=FCollisionShape::MakeCapsule(Entry::Radius,Washroom::HalfHeight);
        if (!PC->GetWorld()->SweepSingleByChannel(Hit,Origin,Origin,FQuat::Identity,ECC_Visibility,
                Shape,FCollisionQueryParams(SCENE_QUERY_STAT(PineveilFurniture),true))) return false;
        const auto* A=Hit.GetActor();
        return A && (A->ActorHasTag(TEXT("Main_bedroom")) || A->ActorHasTag(TEXT("Second_bedroom"))
            || A->ActorHasTag(TEXT("dining_east")) || A->ActorHasTag(TEXT("dining_near"))
            || A->ActorHasTag(TEXT("crate")) || A->ActorHasTag(TEXT("Crockery"))
            || A->ActorHasTag(TEXT("UtilityRack")));
    };
    Game.Map.ArmClear=[](const void* Owner,Point A,Point B,float Z)
    {
        const auto* PC=static_cast<const APineveilController*>(Owner);
        const auto Ray=FCollisionQueryParams(SCENE_QUERY_STAT(PineveilGrip),true);
        return !PC->GetWorld()->SweepTestByChannel(FVector(A.X,A.Y,Z),FVector(B.X,B.Y,Z),
            FQuat::Identity,ECC_Visibility,FCollisionShape::MakeSphere(1.5f),Ray);
    };
    Game.Map.Trace=[](const void* Owner, Point A, Point B)
    {
        const auto* PC=static_cast<const APineveilController*>(Owner);
        const float Z=Washroom::HalfHeight+Entry::StepUp;
        const auto Shape=FCollisionShape::MakeCapsule(Entry::Radius,Washroom::HalfHeight);
        const FCollisionQueryParams Query(SCENE_QUERY_STAT(PineveilPassage),true);
        if (PC->GetWorld()->SweepTestByChannel({A.X,A.Y,Z},{B.X,B.Y,Z},FQuat::Identity,
            ECC_Visibility,Shape,Query)) return false;
        if (!PC->Supported(B)) return false;
        const auto Delta=B-A;
        const float Length=Delta.Length();
        for (float At=Entry::NearJamb(A)?Entry::JambStep:Entry::Radius; At<Length; )
        {
            const auto P=A+Delta*(At/Length);
            if (!PC->Supported(P)) return false;
            At+=Entry::NearJamb(P)?Entry::JambStep:Entry::Radius;
        }
        return true;
    };

    // The model has a basin and a flat bay on its right. Require actual
    // counter surface across the cup base, never a hit on the sink bottom.
    if (!Kitchen || !Supported(Game.Map.Parts().Rinse())) return;
    auto* Top=Kitchen->FindComponentByClass<UStaticMeshComponent>();
    if (!Top || !Top->IsQueryCollisionEnabled()) return;
    const FCollisionQueryParams Query(SCENE_QUERY_STAT(PineveilCounter),true);
    const FVector DZ(0,0,.5);
    for (const int X : {-9,0,9})
    {
        for (const int Y : {-9,0,9})
        {
            const auto Sample=Game.Map.Parts().BasinEdge()+Game.Map.Parts().Counter.Vector({float(X),float(Y)});
            const FVector P(Sample.X,Sample.Y,DrainHeight);
            FHitResult Hit;
            if (!Top->LineTraceComponent(Hit,P+DZ,P-DZ,Query) || Hit.ImpactNormal.Z<.95f) return;
        }
    }
    Game.HasDrainBoard=true;
}
