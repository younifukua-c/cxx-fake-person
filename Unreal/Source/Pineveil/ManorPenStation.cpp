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
    for (const TCHAR* Role : {TEXT("Pen.Frame"),TEXT("Pen.Nest"),TEXT("Pen.Tray"),TEXT("Pen.Divider"),
        TEXT("Pen.Channel"),TEXT("Pen.Cistern"),TEXT("Pen.Trough"),TEXT("Pen.Pipe"),TEXT("Pen.ReserveBowl")})
    {
        int32 Count=0;
        for (auto* Mesh : Parts)
            if (Mesh->ComponentHasTag(FName(Role)) && Mesh->GetStaticMesh() && Mesh->GetMaterial(0)) ++Count;
        if (Count!=1) return false;
    }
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
        if (Stored)
        {
            if (!Mesh->bHiddenInGame) return false;
            Rack.Add(Mesh);
        }
        else
        {
            if (!Mesh->DoesSocketExist(TEXT("Use")) || !Mesh->DoesSocketExist(TEXT("Stand")) ||
                Mesh->GetCollisionResponseToChannel(ECC_Visibility)!=ECR_Block ||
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
    if (!Spare->bHiddenInGame || !Gate->DoesSocketExist(TEXT("UseReserve")) ||
        !Gate->DoesSocketExist(TEXT("StandReserve")) ||
        FVector::Dist(Gate->GetSocketLocation(TEXT("Use")),Gate->GetSocketLocation(TEXT("UseReserve")))<=.1)
        return false;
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
    if (!Installed() || !Point.Contact(Player,Game)) return false;
    auto* Target=Point.Selected.Get();
    const auto Shoulder=Point.ShoulderOf(Player,Game);
    FCollisionQueryParams Ray(SCENE_QUERY_STAT(PenContact),true,&Player);
    auto InReach=[&](const FVector& To)
    {
        return Game.PlayerFit.CanReach(float(FVector::Dist(Shoulder,To)),Game.Day,Game.Home.Player.Fatigue);
    };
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
        // Both points follow the actual latch, independent of the animated birds.
        const double Main=FVector::Dist(Hit.ImpactPoint,Gate->GetSocketLocation(TEXT("Use")));
        const double Other=FVector::Dist(Hit.ImpactPoint,Gate->GetSocketLocation(TEXT("UseReserve")));
        if (FMath::IsNearlyEqual(Main,Other,.05)) return;
        if (Other<Main)
        {
            if (!Stock.Occupied()) return;
            Request=Stock.Reserve.Alive() ? Use::TendReserve : Use::ClearReserve;
        }
        else if (Yard.Bird.Cleared) Request=Use::Transfer;
        else Request=Use::Clear;
    }
    else return;
    Point.Select(Player,*Target,Hit.ImpactPoint);
    Work.Begin(Request,Game,Yard,Seed,Stock,Capacity(),Contact(Player,Game,Request));
}

void FManorPenStation::Hold(ACharacter& Player,const Manor::Session& Game,Manor::Ecology& Yard,unsigned Seed)
{
    if (Work.Continue(Game,Yard,Seed,Stock,Capacity(),
        Contact(Player,Game,Work.Intent))) Refresh(&Yard,Seed,true);
}
