#include "ManorNavigation.h"
#include "NavigationSystem.h"
#include "NavigationData.h"
#include "NavMesh/NavMeshBoundsVolume.h"
#include "Components/BoxComponent.h"
#include "Components/CapsuleComponent.h"
#include "Engine/World.h"
#include "GameFramework/Character.h"
#include "CollisionQueryParams.h"
#include "CollisionShape.h"

void FManorNavigation::BindFloor(UWorld* World,const FBox& Floor)
{
    auto* Nav=UNavigationSystemV1::GetCurrent(World);
    if (!Nav || !Floor.IsValid || !Nav->GetNavigationBounds().IsEmpty()) return;
    auto* Volume=World->SpawnActor<ANavMeshBoundsVolume>();
    if (!Volume) return;
    // The checked-in level predates bounds. The nav system reads the union
    // of registered components, including non-colliding components.
    const FBox Area=Floor.ExpandBy(FVector(60,60,240));
    auto* Bounds=NewObject<UBoxComponent>(Volume);
    Bounds->SetCanEverAffectNavigation(false);
    Bounds->SetCollisionEnabled(ECollisionEnabled::NoCollision);
    Bounds->SetGenerateOverlapEvents(false);
    Bounds->SetMobility(EComponentMobility::Static);
    Bounds->SetupAttachment(Volume->GetRootComponent());
    Bounds->SetRelativeLocation(Volume->GetActorTransform().InverseTransformPosition(Area.GetCenter()));
    Bounds->InitBoxExtent(Area.GetExtent());
    Bounds->RegisterComponent();
    Nav->OnNavigationBoundsUpdated(Volume);
}

void FManorNavigation::Drop()
{
    Pending.Reset();
    Path.Reset();
    Direct=false;
    Next=1;
    Best=TNumericLimits<double>::Max();
    Elapsed=0;
}

void FManorNavigation::Cancel()
{
    Drop();
    Target.Reset();
    Failures=0;
    Retry=0;
    AwaitingBuild=false;
    Attempted=false;
}

void FManorNavigation::ObstacleChanged()
{
    if (!Target.IsSet()) return;
    ++Changes;
    Drop();
    Failures=0;
    Retry=.35f; // coalesce several changes to the same navigation tile
}

void FManorNavigation::Failed()
{
    Drop();
    ++Failures;
    Retry=.5f*Failures;
}

FString FManorNavigation::Summary() const
{
    return FString::Printf(TEXT("nav goals=%u query=%u retry=%u reuse=%u change=%u invalid=%u stall=%u reject=%u wait=%d"),
        Goals,Queries,Replans,Reused,Changes,Invalidated,Stalls,Rejected,int(Waiting()));
}

void FManorNavigation::Request(ACharacter& Who)
{
    if (Attempted) ++Replans;
    Attempted=true;
    auto* World=Who.GetWorld();
    auto* Nav=UNavigationSystemV1::GetCurrent(World);
    const FVector Feet=Who.GetNavAgentLocation();
    const auto& Agent=Who.GetNavAgentPropertiesRef();
    const auto* Data=Nav ? Nav->GetNavDataForProps(Agent,Feet) : nullptr;
    AwaitingBuild=Nav && (!Data || UNavigationSystemV1::IsNavigationBeingBuilt(World));
    FNavLocation From,To;
    const FVector Snap(8,8,24);
    if (Data && Nav->ProjectPointToNavigation(Feet,From,Snap,Data) &&
        Nav->ProjectPointToNavigation(*Target,To,Snap,Data))
    {
        FPathFindingQuery Query(&Who,*Data,From.Location,To.Location);
        Query.SetAllowPartialPaths(false);
        Pending=MakeShared<FAnswer>();
        // Only the per-request mailbox survives a change of goal, load or
        // level teardown. UE dispatches completed query delegates on game thread.
        const auto Done=FNavPathQueryDelegate::CreateLambda(
            [Answer=Pending](uint32,ENavigationQueryResult::Type Result,FNavPathSharedPtr Found)
        {
            if (Result==ENavigationQueryResult::Success && Found && !Found->IsPartial())
            {
                Found->EnableRecalculationOnInvalidation(false);
                Answer->Path=Found;
            }
            Answer->Ready=true;
        });
        ++Queries;
        if (Nav->FindPathAsync(Agent,Query,Done)!=INVALID_NAVQUERYID) return;
        Pending.Reset();
    }
    // Permit only a clear, same-floor approach during tile startup or if
    // a broad imported convex hull hides an otherwise reachable worktop.
    FCollisionQueryParams Check(SCENE_QUERY_STAT(ManorApproach),true,&Who);
    const auto* Capsule=Who.GetCapsuleComponent();
    const auto Start=Who.GetActorLocation();
    const FVector Flat(Target->X,Target->Y,Start.Z);
    const auto Body=FCollisionShape::MakeCapsule(Capsule->GetScaledCapsuleRadius(),
        Capsule->GetScaledCapsuleHalfHeight()-1.f);
    if (FMath::Abs(Target->Z-Feet.Z)<8 && !World->SweepTestByChannel(
        Start,Flat,FQuat::Identity,ECC_Pawn,Body,Check))
    {
        Direct=true;
        return;
    }
    ++Rejected;
    Failed();
}

FVector FManorNavigation::Direction(ACharacter& Who,const FVector& Destination,float Dt)
{
    if (!Target.IsSet() || !Target->Equals(Destination,.5))
    {
        Cancel();
        ++Goals;
        Target=Destination;
    }
    if (Retry>0 && (Retry-=Dt)>0) return FVector::ZeroVector;
    if (Waiting())
    {
        // One wake-up on completion of the original tile build. A permanently
        // blocked, fully built route sleeps until the world or intent changes.
        if (!AwaitingBuild) return FVector::ZeroVector;
        Retry=1;
        const auto* Nav=UNavigationSystemV1::GetCurrent(Who.GetWorld());
        if (!Nav || !Nav->GetDefaultNavDataInstance() ||
            UNavigationSystemV1::IsNavigationBeingBuilt(Who.GetWorld())) return FVector::ZeroVector;
        AwaitingBuild=false;
        Failures=0;
    }
    if (Path || Direct) ++Reused;
    if (Pending)
    {
        if (!Pending->Ready && (Elapsed+=Dt)<3.f) return FVector::ZeroVector;
        Path=Pending->Path;
        Pending.Reset();
        Elapsed=0;
        if (!Path)
        {
            ++Rejected;
            Failed();
            return FVector::ZeroVector;
        }
    }
    if (Path && !Path->IsValid())
    {
        ++Invalidated;
        Failed();
        return FVector::ZeroVector;
    }
    if (!Path && !Direct)
    {
        Request(Who);
        if (!Direct) return FVector::ZeroVector;
    }
    const auto Here=Who.GetActorLocation();
    FVector Aim=*Target;
    if (Path)
    {
        const auto& Points=Path->GetPathPoints();
        while (Next<Points.Num()-1 && FVector::Dist2D(Here,Points[Next].Location)<6)
        {
            ++Next;
            Best=TNumericLimits<double>::Max();
        }
        if (Next<Points.Num()-1) Aim=Points[Next].Location;
    }
    const double Gap=FVector::Dist2D(Here,Aim);
    if (Gap+1<Best) { Best=Gap; Elapsed=0; }
    else if ((Elapsed+=Dt)>1.25f)
    {
        ++Stalls;
        Failed();
        return FVector::ZeroVector;
    }
    return FVector(Aim.X-Here.X,Aim.Y-Here.Y,0);
}
