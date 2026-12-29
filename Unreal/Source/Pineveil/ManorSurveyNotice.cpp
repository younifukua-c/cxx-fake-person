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

bool APineveilController::CanCallResident(const ACharacter& Person) const
{
    const bool Other=&Person==Housemate.Get();
    if ((!Other && (&Person!=SurveyResident.Get() || Game.Home.Helping)) || WashUser.Get()==&Person) return false;
    return (Other ? HousemateShift.Task : Game.Home.Task)==Manor::Occupation::Errand &&
        FVector::DistSquared(Person.GetActorLocation(),SurveyPawn->GetActorLocation())<=FMath::Square(180.) &&
        SurveySight(Person,70);
}

FVector APineveilController::SupplySite(const ACharacter& Person) const
{
    const auto Point=(&Person==Housemate.Get() ? HousemateRecall : ResidentRecall).Site.Stop;
    return FVector(Point.X,Point.Y,ServicePoints[Manor::Service::Store]->GetActorLocation().Z);
}

bool APineveilController::AtSupplySite(const ACharacter& Person) const
{
    const auto Feet=Person.GetNavAgentLocation();
    const auto Site=SupplySite(Person);
    return Person.GetCharacterMovement()->IsMovingOnGround() &&
        FVector::Dist2D(Feet,Site)<=Manor::Service::Reach && FMath::Abs(Feet.Z-Site.Z)<5;
}

bool APineveilController::NoticeSupply(ACharacter& Person,float Seconds,bool AtShelf)
{
    const bool Other=&Person==Housemate.Get();
    auto& Delay=Other ? HousemateDelay : NoticeDelay;
    auto& Checking=Other ? CheckingOther : CheckingSupply;
    auto& Memory=Other ? HousemateRecall : ResidentRecall;
    const auto& Body=Other ? HousemateBody : Game.Father;
    const auto& Fit=Other ? Manor::SecondFit : Game.ResidentFit;
    const auto& Needs=Other ? HousemateShift.Resident : Game.Home.Resident;
    // A single bound interest. No world iteration, even for distant residents.
    Delay-=Seconds;
    if (!Checking && Delay>0) return false;
    Checking=false;
    auto* Item=ErrandItem.Get();
    Delay=1.f;
    if (!Item || Item->IsHidden() || Item==Carry.HeldActor(Game)) return false;
    auto* Mesh=Item->FindComponentByClass<UStaticMeshComponent>();
    if (!Mesh || !Mesh->IsVisible() || !Mesh->IsQueryCollisionEnabled()) return false;
    const auto Eye=Person.GetActorLocation()+FVector(0,0,70);
    const auto Centre=Mesh->Bounds.Origin;
    const auto Offset=Centre-Eye;
    const auto Facing=Body.Facing;
    const double Range=Offset.Size2D();
    if (Range>600 || Offset.X*Facing.X+Offset.Y*Facing.Y<Range*.5) return false;
    Delay=Range<=200 ? .18f : .65f;
    FCollisionQueryParams Query(SCENE_QUERY_STAT(PineveilWitness),true,&Person);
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

    const Manor::Point Object{float(Centre.X),float(Centre.Y)};
    const auto From=(Body.Feet-Object).Unit();
    const float StandOff=.72f*(Fit.Arm+Fit.Hand);
    const auto Stand=(Memory.Site.Stop-Object).Length()<=StandOff+5 ?
        Memory.Site.Stop : Object+From*StandOff;
    Memory.Witness(Object,Stand,SurveyTime(),true);

    // An actual shelf check is work. Reach alone never transfers ownership.
    if (!AtShelf || !AtSupplySite(Person)) return false;
    const double Up=FMath::Max(0.,Rim.Z-Person.GetNavAgentLocation().Z-Fit.ShoulderZ);
    const auto Reach=float(FMath::Sqrt(Range*Range+Up*Up));
    Checking=Fit.Test(Manor::ChinaRim,Reach,Game.Day,Needs.Fatigue)==Manor::Access::Ready;
    return Checking;
}
