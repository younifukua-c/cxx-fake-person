#include "PineveilPlay.h"
#include "ManorService.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/World.h"
#include "GameFramework/Character.h"
#include "GameFramework/CharacterMovementComponent.h"
#include "CollisionQueryParams.h"

double APineveilController::SurveyTime() const
{
    return (Game.Day-1)*1440.+Game.Minute;
}

bool APineveilController::CanCallResident() const
{
    return Game.Home.Task==Manor::Occupation::Errand && !Game.Home.Helping &&
        FVector::DistSquared2D(SurveyResident->GetActorLocation(),SurveyPawn->GetActorLocation())<=FMath::Square(180.) &&
        SurveySight(70);
}

FVector APineveilController::SupplySite() const
{
    const auto Point=ResidentRecall.Site.Stop;
    return FVector(Point.X,Point.Y,ServicePoints[Manor::Service::Store]->GetActorLocation().Z);
}

bool APineveilController::AtSupplySite() const
{
    const auto Feet=SurveyResident->GetNavAgentLocation();
    const auto Site=SupplySite();
    return SurveyResident->GetCharacterMovement()->IsMovingOnGround() &&
        FVector::Dist2D(Feet,Site)<=Manor::Service::Reach && FMath::Abs(Feet.Z-Site.Z)<5;
}

bool APineveilController::NoticeSupply(float Seconds,bool AtShelf)
{
    // A single bound interest. No world iteration, even for distant residents.
    NoticeDelay-=Seconds;
    if (!CheckingSupply && NoticeDelay>0) return false;
    CheckingSupply=false;
    auto* Item=ErrandItem.Get();
    NoticeDelay=1.f;
    if (!Item || Item->IsHidden()) return false;
    auto* Mesh=Item->FindComponentByClass<UStaticMeshComponent>();
    if (!Mesh || !Mesh->IsVisible() || !Mesh->IsQueryCollisionEnabled()) return false;
    const auto Eye=SurveyResident->GetActorLocation()+FVector(0,0,70);
    const auto Centre=Mesh->Bounds.Origin;
    const auto Offset=Centre-Eye;
    const auto Facing=Game.Father.Facing;
    const double Range=Offset.Size2D();
    if (Range>600 || Offset.X*Facing.X+Offset.Y*Facing.Y<Range*.5) return false;
    NoticeDelay=Range<=200 ? .18f : .65f;
    FCollisionQueryParams Query(SCENE_QUERY_STAT(PineveilWitness),true,SurveyResident);
    FHitResult Hit;
    // The cutaway camera never removes occluders from this trace. Require a
    // positive hit on the article, not a clear ray towards its owner or room.
    const FVector Rim=Centre+FVector(0,0,.65*Mesh->Bounds.BoxExtent.Z);
    const auto HitsItem=[&](FVector P)
    {
        return GetWorld()->LineTraceSingleByChannel(Hit,Eye,P+(P-Eye).GetSafeNormal()*12,
            ECC_Visibility,Query) && Hit.GetComponent()==Mesh;
    };
    if (!HitsItem(Rim) && !HitsItem(Centre)) return false;

    const auto& Fit=Game.ResidentFit;
    const Manor::Point Object{float(Centre.X),float(Centre.Y)};
    const auto From=(Game.Father.Feet-Object).Unit();
    const float StandOff=.72f*(Fit.Arm+Fit.Hand);
    const auto Stand=(ResidentRecall.Site.Stop-Object).Length()<=StandOff+5 ?
        ResidentRecall.Site.Stop : Object+From*StandOff;
    ResidentRecall.Witness(Object,Stand,SurveyTime(),true);

    // An actual shelf check is work. Reach alone never transfers ownership.
    if (!AtShelf || !AtSupplySite()) return false;
    const double Up=FMath::Max(0.,Rim.Z-SurveyResident->GetNavAgentLocation().Z-Fit.ShoulderZ);
    const auto Reach=float(FMath::Sqrt(Range*Range+Up*Up));
    CheckingSupply=Fit.Test(Manor::ChinaRim,Reach,Game.Day,Game.Home.Resident.Fatigue)==Manor::Access::Ready;
    return CheckingSupply;
}
