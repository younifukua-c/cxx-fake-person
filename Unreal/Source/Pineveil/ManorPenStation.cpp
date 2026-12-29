#include "ManorPenStation.h"
#include "Components/StaticMeshComponent.h"
#include "Components/SkeletalMeshComponent.h"
#include "Engine/World.h"
#include "GameFramework/Character.h"
#include "GameFramework/CharacterMovementComponent.h"
#include "CollisionQueryParams.h"

bool FManorPenStation::Installed() const
{
    return !Id.IsNone() && Hopper.IsValid() && Tap.IsValid() && Egg.IsValid() &&
        Gate.IsValid() && Bird.IsValid() && Spare.IsValid() && !Rack.IsEmpty() &&
        !Rack.ContainsByPredicate([](const Part& P){ return !P.IsValid(); });
}

bool FManorPenStation::Bind(AActor& Owner)
{
    if (Owner.Tags.Num()<3 || Owner.Tags[1].IsNone() || Owner.IsHidden()) return false;
    TInlineComponentArray<UStaticMeshComponent*> Parts(&Owner);
    for (auto* Mesh : Parts)
    {
        const bool Stored=Mesh->ComponentHasTag(TEXT("Pen.StoredEgg"));
        Part* Target=nullptr;
        auto Assign=[&](const TCHAR* Tag,Part& Output)
        {
            if (!Mesh->ComponentHasTag(FName(Tag))) return true;
            if (Stored || Target || Output.IsValid()) return false;
            Target=&Output;
            return true;
        };
        if (!Assign(TEXT("Pen.Hopper"),Hopper) || !Assign(TEXT("Pen.Tap"),Tap) ||
            !Assign(TEXT("Pen.Gate"),Gate) || !Assign(TEXT("Pen.Egg"),Egg)) return false;
        if (!Stored && !Target) continue;
        if (!Mesh->GetStaticMesh() || !Mesh->GetVisibleFlag()) return false;
        if (Stored) Rack.Add(Mesh);
        else
        {
            if (Mesh->GetCollisionResponseToChannel(ECC_Visibility)!=ECR_Block ||
                !Mesh->IsQueryCollisionEnabled()) return false;
            *Target=Mesh;
        }
    }
    TInlineComponentArray<USkeletalMeshComponent*> Flock(&Owner);
    for (auto* Hen : Flock)
    {
        const bool Main=Hen->ComponentHasTag(TEXT("Pen.Hen"));
        const bool Stocked=Hen->ComponentHasTag(TEXT("Pen.ReserveHen"));
        if (!Main && !Stocked) continue;
        auto& Target=Main ? Bird : Spare;
        if (Main==Stocked || Target.IsValid() || !Hen->GetSkeletalMeshAsset() || !Hen->GetVisibleFlag()) return false;
        Target=Hen;
    }
    if (!Bird.IsValid() || !Spare.IsValid() || !Egg.IsValid() || Rack.IsEmpty() ||
        !Hopper.IsValid() || !Gate.IsValid() || !Tap.IsValid()) return false;
    for (const Part& Slot : Rack)
        if (Slot->GetStaticMesh()!=Egg->GetStaticMesh()) return false;
    Rack.Sort([](const Part& A,const Part& B){ return A->GetFName().LexicalLess(B->GetFName()); });
    // The authored spare mesh is a hidden display slot, never stock.
    if (!Spare->bHiddenInGame) return false;
    Id=Owner.Tags[1];
    return true;
}

void FManorPenStation::Refresh(const Manor::Ecology* Yard,unsigned Seed,bool Force)
{
    if (!Force && Yard && LastMinute==Yard->Through) return;
    if (!Installed()) return;
    LastMinute=Yard ? Yard->Through : -1;
    auto Show=[](UPrimitiveComponent& Mesh,bool Visible)
    {
        if (Mesh.bHiddenInGame==Visible) Mesh.SetHiddenInGame(!Visible);
        const auto Query=Visible ? ECollisionEnabled::QueryOnly : ECollisionEnabled::NoCollision;
        if (Mesh.GetCollisionEnabled()!=Query) Mesh.SetCollisionEnabled(Query);
    };
    Show(*Bird.Get(),Yard && !Yard->Bird.Cleared);
    Show(*Spare.Get(),Yard && Stock.Occupied());
    Show(*Egg.Get(),Yard && Yard->EggAvailable(Seed));
    for (int I=0; I<Rack.Num(); ++I) Show(*Rack[I].Get(),Yard && I<Stock.Eggs);
}

bool FManorPenStation::Contact(ACharacter& Player,const Manor::Session& Game,Manor::PenUse Request) const
{
    auto* Target=Selected.Get();
    if (!Target || !Installed() || !Target->GetStaticMesh() || !Target->IsQueryCollisionEnabled() || !Target->IsVisible() ||
        Target->bHiddenInGame || !Target->GetOwner() || Target->GetOwner()->IsHidden() ||
        !Target->GetComponentTransform().Equals(Fixture,.01) ||
        !Player.GetCharacterMovement()->IsMovingOnGround() ||
        !Player.GetVelocity().IsNearlyZero(1.) || !Player.GetActorLocation().Equals(Start,1.)) return false;
    const auto& Fit=Game.PlayerFit;
    const FVector Shoulder=Player.GetNavAgentLocation()+FVector(0,0,Fit.ShoulderZ);
    const FVector Eye=Player.GetActorLocation()+FVector(0,0,70);
    FCollisionQueryParams Ray(SCENE_QUERY_STAT(PenContact),true,&Player);
    auto AtControl=[&](const FVector& From)
    {
        FHitResult Hit;
        return Player.GetWorld()->LineTraceSingleByChannel(Hit,From,Touch+(Touch-From).GetSafeNormal()*2,
            ECC_Visibility,Ray) && Hit.GetComponent()==Target;
    };
    auto InReach=[&](const FVector& To)
    {
        return Fit.CanReach(float(FVector::Dist(Shoulder,To)),Game.Day,Game.Home.Player.Fatigue);
    };
    if (!InReach(Touch) || !AtControl(Eye) || !AtControl(Shoulder)) return false;
    if ((Request==Manor::PenUse::Transfer || Request==Manor::PenUse::TendReserve ||
        Request==Manor::PenUse::ClearReserve) &&
        (Spare->bHiddenInGame || !Spare->GetSkeletalMeshAsset() || !Spare->IsVisible())) return false;
    if (Request!=Manor::PenUse::Collect) return true;
    if (!Rack.IsValidIndex(Stock.Eggs) || !Rack[Stock.Eggs]->bHiddenInGame ||
        Rack[Stock.Eggs]->GetStaticMesh()!=Target->GetStaticMesh()) return false;
    const auto Slot=Rack[Stock.Eggs]->Bounds.Origin;
    Ray.AddIgnoredComponent(Target);
    return InReach(Slot) && !Player.GetWorld()->LineTraceTestByChannel(Shoulder,Slot,ECC_Visibility,Ray);
}

void FManorPenStation::Select(const FHitResult& Hit,ACharacter& Player,const Manor::Session& Game,
    const Manor::Ecology& Yard,unsigned Seed)
{
    using Use=Manor::PenUse;
    Work.Cancel();
    auto* Target=Cast<UStaticMeshComponent>(Hit.GetComponent());
    if (!Target || !Installed()) return;
    Use Request=Use::None;
    if (Target==Hopper.Get()) Request=Use::Scatter;
    else if (Target==Tap.Get()) Request=Yard.Valve ? Use::Shut : Use::Open;
    else if (Target==Egg.Get()) Request=Use::Collect;
    else if (Target==Gate.Get())
    {
        // The side nearest the spare serves its bowl, even after the main hen dies.
        // Keep the other half available for clearing and transfer.
        const auto TowardSpare=Spare->Bounds.Origin-Gate->Bounds.Origin;
        const bool SpareSide=FVector::DotProduct(Hit.ImpactPoint-Gate->Bounds.Origin,TowardSpare)>0;
        if (Stock.Occupied() && (SpareSide || Yard.Bird.Alive()))
            Request=Stock.Reserve.Alive() ? Use::TendReserve : Use::ClearReserve;
        else if (Yard.Bird.Cleared) Request=Use::Transfer;
        else Request=Use::Clear;
    }
    else return;
    Selected=Target;
    Touch=Hit.ImpactPoint;
    Start=Player.GetActorLocation();
    Fixture=Target->GetComponentTransform();
    Work.Begin(Request,Game,Yard,Seed,Stock,Capacity(),Contact(Player,Game,Request));
}

void FManorPenStation::Hold(ACharacter& Player,const Manor::Session& Game,Manor::Ecology& Yard,unsigned Seed)
{
    if (Work.Continue(Game,Yard,Seed,Stock,Capacity(),
        Contact(Player,Game,Work.Intent))) Refresh(&Yard,Seed,true);
}
