#include "ManorCarry.h"
#include "Engine/StaticMesh.h"
#include "CollisionShape.h"

bool FManorCarry::Rest(const FItem& Item,FName Base,const FTransform& At,const TArray<AActor*>* Ignore) const
{
    auto* Surface=Supports.FindRef(Base).Get();
    if (!Surface || !Surface->IsQueryCollisionEnabled() || !Surface->IsVisible() ||
        Surface->GetOwner()->IsHidden() || !Item.Ready() || !At.IsValid() ||
        !At.GetScale3D().Equals(FVector::OneVector) || At.GetRotation().GetUpVector().Z<.99999) return false;
    const auto* Owner=Surface->GetOwner();
    if (Base!=Item.Origin && !Owner->ActorHasTag(TEXT("Role.Table")) &&
        !Owner->ActorHasTag(TEXT("Role.Desk"))) return false;

    // Actual triangle contact at the centre and around the base. Never use
    // the top of a combined furniture/decoration bounding box as a shelf.
    const auto Box=Item.Object->GetStaticMesh()->GetBoundingBox();
    const auto Extent=Box.GetExtent();
    FCollisionQueryParams Ray(SCENE_QUERY_STAT(PineveilSupport),true,Item.Object->GetOwner());
    if (Ignore) Ray.AddIgnoredActors(*Ignore);
    for (int X=-1; X<=1; ++X)
    for (int Y=-1; Y<=1; ++Y)
    {
        const FVector Probe=At.TransformPosition(Box.GetCenter()+Extent*FVector(.98*X,.98*Y,-1));
        FHitResult Hit;
        if (!Surface->GetWorld()->LineTraceSingleByChannel(Hit,Probe+FVector(0,0,.5),Probe-FVector(0,0,.5),
            ECC_Visibility,Ray) || Hit.GetComponent()!=Surface || Hit.ImpactNormal.Z<.995 ||
            FMath::Abs(Hit.ImpactPoint.Z-Probe.Z)>.04) return false;
    }
    return true;
}

bool FManorCarry::Clear(const FItem& Item,const FTransform& At,bool Sweep,
    const TArray<AActor*>* Ignore) const
{
    if (!Item.Ready() || !At.IsValid() || !At.GetScale3D().Equals(FVector::OneVector)) return false;
    auto* M=Item.Object.Get();
    const auto Box=M->GetStaticMesh()->GetBoundingBox();
    const auto Half=Box.GetExtent();
    if (Half.GetMin()<=0) return false;
    // Remove only the contact skin. The thinnest current item is 7.8 mm high.
    const auto Shape=FCollisionShape::MakeBox(Half-FVector(0,0,FMath::Min(.05,Half.Z*.15)));
    FCollisionQueryParams Query(SCENE_QUERY_STAT(PineveilCarry),true,M->GetOwner());
    if (Ignore) Query.AddIgnoredActors(*Ignore);
    const auto From=M->GetComponentTransform();
    const auto Q=At.GetRotation();
    const auto R=From.GetRotation();
    const double Arc=R.AngularDistance(Q)*Half.Size();
    if (Sweep && Arc>MaxSweepSteps*MaxArcSegment) return false;
    const int Steps=Sweep ? FMath::Max(1,FMath::CeilToInt(Arc/MaxArcSegment)) : 1;
    FVector Last=From.TransformPosition(Box.GetCenter());
    for (int I=1; I<=Steps; ++I)
    {
        const double Alpha=double(I)/Steps;
        const auto Rot=FQuat::Slerp(R,Q,Alpha);
        const auto Centre=FMath::Lerp(From.GetLocation(),At.GetLocation(),Alpha)+Rot.RotateVector(Box.GetCenter());
        if (Sweep && !Last.Equals(Centre,.001) &&
            M->GetWorld()->SweepTestByChannel(Last,Centre,Rot,ECC_Visibility,Shape,Query)) return false;
        if (M->GetWorld()->OverlapBlockingTestByChannel(Centre,Rot,ECC_Visibility,Shape,Query)) return false;
        Last=Centre;
    }
    return true;
}

bool FManorCarry::Blocks(const FVector& Centre,const FVector& Half,const FQuat& Rotation) const
{
    // Fixtures use pawn clearance. Include small visibility-blocking articles
    // as well, even when the player's capsule does not enter the door arc.
    const FTransform ToLocal=FTransform(Rotation,Centre).Inverse();
    const FBox Volume(-Half,Half);
    for (const auto& Pair : Items)
    {
        const auto* M=Pair.Value.Object.Get();
        if (!M || !M->GetStaticMesh() || Volume.Intersect(M->GetStaticMesh()->GetBoundingBox()
            .TransformBy(M->GetComponentTransform()*ToLocal))) return true;
    }
    return false;
}
