#include "ManorCarry.h"
#include "Engine/StaticMesh.h"

bool FManorCarry::Compatible(const UManorSurveySave& Record) const
{
    if (!Record.PlacementVersion) return Record.Placements.IsEmpty();
    if (Record.PlacementVersion!=1 || Record.Placements.Num()!=Items.Num()) return false;
    TSet<int32> Used;
    bool Full=Record.bHeld;
    for (const auto& Row : Record.Placements)
    {
        const auto* Item=Items.Find(Row.Slot);
        if (!Item || !Item->Ready() || Item->Id!=Row.Item || Item->Mesh!=Row.Mesh ||
            !Row.Local.IsValid() || !Row.Local.GetScale3D().Equals(FVector::OneVector) ||
            Used.Contains(Row.Slot)) return false;
        Used.Add(Row.Slot);
        if (Row.Support.IsNone())
        {
            if (Full || Row.Take.IsNone() || Row.Take!=Item->Take || Row.Local.GetLocation().Size()>200) return false;
            Full=true;
        }
        else if (!Row.Take.IsNone() || !Supports.FindRef(Row.Support).IsValid()) return false;
    }
    return true;
}

bool FManorCarry::Store(const Manor::Session& Game,const ACharacter& Player,UManorSurveySave& Record) const
{
    if (Blocked || Busy()) return false;
    Record.PlacementVersion=1;
    for (const auto& Pair : Items)
    {
        const auto& Item=Pair.Value;
        if (!Item.Ready()) return false;
        const auto At=Item.Object->GetComponentTransform();
        FManorPlacement Row;
        Row.Slot=Pair.Key;
        Row.Item=Item.Id;
        Row.Mesh=Item.Mesh;
        Row.Support=Item.Base;
        if (Game.Dishes.Held()==Row.Slot)
        {
            FTransform Pose;
            bool Attached=false,Released=false;
            if (!Row.Support.IsNone() || !Wrist(Item,Player,Pose,Attached,Released) || !Attached ||
                !Aligned(Pose,At) || !Clear(Item,At,false)) return false;
            Row.Take=Item.Take;
            Row.Local=At.GetRelativeTransform(Player.GetActorTransform());
        }
        else
        {
            auto* Base=Supports.FindRef(Item.Base).Get();
            if (!Base || (!At.Equals(Item.Initial,.001) &&
                (!Rest(Item,Item.Base,At) || !Clear(Item,At,false)))) return false;
            Row.Local=At.GetRelativeTransform(Base->GetComponentTransform());
        }
        Record.Placements.Add(Row);
    }
    return Compatible(Record);
}

// Prime the approved upper-body layer before restoring a held article in a
// new process. Nothing has been moved, reserved in the rack or awarded yet.
bool FManorCarry::BeginRegrip(const UManorSurveySave& Record,const ACharacter& Player,const Manor::Session& Game)
{
    if (Game.Holding() || Game.Home.Helping || !Player.GetVelocity().IsNearlyZero(1.)) return false;
    for (const auto& Row : Record.Placements)
    {
        if (!Row.Support.IsNone()) continue;
        FIntent Next;
        Next.Slot=Row.Slot;
        Next.Goal=Row.Local*Player.GetActorTransform();
        Next.Rejoining=true;
        Intent=Next;
        return true;
    }
    return false;
}

bool FManorCarry::Regripped(const ACharacter& Player,float Dt)
{
    if (!Intent.IsSet() || !Intent->Rejoining || (Intent->Remaining-=Dt)<=0)
    {
        Cancel();
        return false;
    }
    FTransform Pose;
    bool Attached=false,Released=false;
    if (!Wrist(Items.FindChecked(Intent->Slot),Player,Pose,Attached,Released) || !Attached ||
        !Aligned(Pose,Intent->Goal)) return false;
    Cancel();
    return true;
}

void FManorCarry::IgnoreCurrent(FCollisionQueryParams& Query) const
{
    for (const auto& Pair : Items)
        if (Pair.Value.Object.IsValid()) Query.AddIgnoredActor(Pair.Value.Object->GetOwner());
}

void FManorCarry::Rollback(const TArray<FManorPlacement>& Before)
{
    for (const auto& Row : Before)
    {
        auto& Item=Items.FindChecked(Row.Slot);
        Item.Base=Row.Support;
        Item.Object->GetOwner()->SetActorTransform(Row.Local);
    }
}

void FManorCarry::Resume(const ACharacter& Player)
{
    Cancel();
    Blocked=false;
    SafePlayer=Player.GetActorTransform();
}

bool FManorCarry::Restore(const UManorSurveySave& Record,Manor::Session& Saved,ACharacter& Player,
    const TArray<ACharacter*>& Occupants,const TArray<FVector>& People,TArray<FManorPlacement>& Before)
{
    if (!Compatible(Record)) return false;
    TArray<AActor*> Ignore;
    for (auto* Actor : Occupants) Ignore.Add(Actor);
    const auto Facing=FVector(Record.Facing.X,Record.Facing.Y,0).Rotation();
    const FTransform Root(Facing,Record.Position);
    // Stage all final transforms before querying. Otherwise two objects
    // swapping places collide with their old selves. The caller owns rollback.
    for (auto& Pair : Items)
    {
        auto& Item=Pair.Value;
        if (!Item.Ready()) return false;
        auto* Object=Item.Object->GetOwner();
        const auto* Row=Record.Placements.FindByPredicate([&](const FManorPlacement& P){ return P.Slot==Pair.Key; });
        const auto Base=Row ? Row->Support : Item.Origin;
        const bool Held=Base.IsNone();
        FTransform At=Item.Initial;
        if (Held)
        {
            FTransform Pose;
            bool Attached=false,Released=false;
            if (Record.bHeld || Saved.Holding() || Saved.Home.Helping ||
                !Wrist(Item,Player,Pose,Attached,Released) || !Attached ||
                !Aligned(Pose,Row->Local*Player.GetActorTransform())) return false;
            At=Row->Local*Root;
        }
        else if (Row) At=Row->Local*Supports.FindChecked(Base)->GetComponentTransform();

        FManorPlacement Old;
        Old.Slot=Pair.Key;
        Old.Support=Item.Base;
        Old.Local=Object->GetActorTransform();
        Before.Add(Old);
        if (!At.IsValid() || (!Old.Local.Equals(At,.001) && !Object->SetActorTransform(At)) ||
            !Object->GetActorTransform().Equals(At,.001)) return false;
        Item.Base=Base;
        Saved.Dishes.Items[Pair.Key].Place=Held ? Manor::BowlPlace::Held :
            Base==Item.Origin ? Manor::BowlPlace::Shelf : Manor::BowlPlace::Table;
    }
    for (const auto& Pair : Items)
    {
        const auto& Item=Pair.Value;
        const auto At=Item.Object->GetComponentTransform();
        const bool Original=Item.Base==Item.Origin && At.Equals(Item.Initial,.001);
        if (!Original && ((!Item.Base.IsNone() && !Rest(Item,Item.Base,At,&Ignore)) ||
            !Clear(Item,At,false,&Ignore))) return false;
        const auto Box=Item.Object->GetStaticMesh()->GetBoundingBox();
        for (const auto& Centre : People)
        {
            // A saved occupant must not materialize through an article.
            const auto P=At.InverseTransformPosition(Centre);
            if (Box.ExpandBy(FVector(20,20,88)).IsInside(P)) return false;
        }
    }
    return true;
}
