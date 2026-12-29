#include "ManorCropStation.h"
#include "Components/SkeletalMeshComponent.h"

FTransform FManorCropStation::ReturnPose(const Portable& What,Manor::FieldItem Item) const
{
    return Item.Type==Manor::FieldItem::Kind::Can ? Tools[Item.Index].RestPose() : What.Home;
}

TOptional<FManorCropStation::FHandContact> FManorCropStation::HandContact(
    const USkeletalMeshComponent& Body,const Manor::Session& Game) const
{
    using Use=Manor::FieldUse;
    using K=Manor::FieldItem::Kind;
    if (!Enabled || Holder.Get()!=&Body || !Kit.IsValid()) return {};
    const auto Held=Game.FieldHand;
    const bool Carry=Held.Type!=K::Empty;
    const auto& Intent=Work.Target;
    if (!Carry && Intent.Use!=Use::Lift && Intent.Use!=Use::Pick) return {};
    if (Intent.Use!=Use::None && !Work.Before.Matches(Held)) return {};
    const auto Item=Carry ? Held : Intent.Item;
    const auto* What=Find(Item);
    if (!What || !What->Part.IsValid() || !Holder->GetSocketByName(What->Hand)) return {};
    const auto* Part=What->Part.Get();
    if (Part->bHiddenInGame || !Part->IsVisible() || !Part->DoesSocketExist(TEXT("Grip"))) return {};

    FHandContact Out;
    Out.Item=Item;
    Out.Hand=What->Hand;
    // The proposed transfer only enters the feasibility check in Touch().
    Out.Grip=Item.Type==K::Can ? What->Grip.Loaded(Stock.Tools[Item.Index].Water) : What->Grip;
    Out.GripLocal=Part->GetSocketTransform(TEXT("Grip"),RTS_Component);
    Out.GripLocal.RemoveScaling();
    Out.Held=Carry;
    if (!Carry) Out.TargetWorld=Part->GetSocketTransform(TEXT("Grip"));
    else if (Intent.Use==Use::Return && Intent.Item.Matches(Held) &&
        (Item.Type!=K::Can || Tools[Item.Index].Rest.IsValid()))
        Out.TargetWorld=Out.GripLocal*ReturnPose(*What,Item);
    if (Out.TargetWorld.IsSet()) Out.TargetWorld.GetValue().RemoveScaling();
    return TOptional<FHandContact>(Out);
}

bool FManorCropStation::Touch(ACharacter& Player,const Manor::Session& Game,
    const Manor::FieldTarget& Action,const Manor::Ecology& Yard) const
{
    using Use=Manor::FieldUse;
    using K=Manor::FieldItem::Kind;
    if (!Enabled || !Holder.IsValid() || !Kit.IsValid() || !Point.Contact(Player,Game)) return false;
    if (Work.Target.Use!=Use::None && Work.Due(Game) && !Intact()) return false;
    const auto* What=Find(Action.Item);
    if (!What || !What->Part.IsValid() || !Holder->GetSocketByName(What->Hand) ||
        (Action.Use==Use::Fill && !Connected())) return false;
    if (Action.Use==Use::Cover) return true;
    const auto* Part=What->Part.Get();
    const auto Shoulder=Point.ShoulderOf(Player,Game);
    auto Grip=What->Grip;
    if (Action.Item.Type==K::Can)
    {
        const auto& Can=Stock.Tools[Action.Item.Index];
        int Water=Can.Water;
        if (Action.Use==Use::Fill) Water+=Can.Draw(Yard,Game,What->Grip);
        Grip=Grip.Loaded(Water);
    }
    const bool Returning=Action.Use==Use::Return;
    const bool Cradle=Returning && Action.Item.Type==K::Can;
    if (Cradle && (!Tools[Action.Item.Index].Rest.IsValid() ||
        Point.Selected.Get()!=Tools[Action.Item.Index].Rest.Get())) return false;
    const auto Home=Returning ? ReturnPose(*What,Action.Item) : What->Home;
    const auto Current=Part->GetSocketLocation(TEXT("Grip"));
    const FVector GripAt=Returning ? Home.TransformPosition(
        Part->GetSocketTransform(TEXT("Grip"),RTS_Component).GetLocation()) : Current;
    const auto Access=Game.PlayerFit.Test(Grip,float(FVector::Dist(Shoulder,GripAt)),Game.Day,Game.Home.Player.Fatigue);
    if (Access!=Manor::Access::Ready)
    {
        // A weakened grip may release directly onto the original support,
        // never lift, reach further or snap across the room to deposit.
        if (!Cradle || Access!=Manor::Access::NoGrip || Current.Z<GripAt.Z ||
            Current.Z-GripAt.Z>9. || FVector::Dist2D(Current,GripAt)>.5*Grip.Opening ||
            !Part->GetComponentQuat().Equals(Home.GetRotation(),.01)) return false;
    }
    FCollisionQueryParams Query(SCENE_QUERY_STAT(CropReach),true,&Player);
    Query.AddIgnoredComponent(Part);
    auto Clear=[&](FVector From,FVector To)
    {
        return !Player.GetWorld()->LineTraceTestByChannel(From,To,ECC_Visibility,Query);
    };
    if (Returning || Action.Use==Use::Lift || Action.Use==Use::Pick)
        return Clear(Shoulder,GripAt) && Clear(GripAt,Holder->GetSocketLocation(What->Hand));
    if (Action.Use==Use::Sow)
    {
        const FVector At=Beds[Action.Bed].Soil->GetSocketLocation(TEXT("Sow"));
        return Game.PlayerFit.CanReach(float(FVector::Dist(Shoulder,At)),Game.Day,Game.Home.Player.Fatigue) &&
            Clear(GripAt,At);
    }
    if (Action.Use==Use::Fill)
    {
        const FVector Mouth=Part->GetSocketLocation(TEXT("Fill"));
        const double Radius=FVector::Dist2D(Mouth,Part->GetSocketLocation(TEXT("FillEdge")));
        const FVector Outlet=Tap->GetSocketLocation(TEXT("Outlet"));
        return Outlet.Z>Mouth.Z && FVector::Dist2D(Outlet,Mouth)<Radius &&
            Clear(Outlet-FVector(0,0,.1),Mouth);
    }
    if (Action.Use!=Use::Pour) return false;
    const FVector Spout=Part->GetSocketLocation(TEXT("Spout"));
    FHitResult Hit;
    return Player.GetWorld()->LineTraceSingleByChannel(Hit,Spout,Spout-FVector(0,0,Game.PlayerFit.ShoulderZ+
        Game.PlayerFit.Arm+Game.PlayerFit.Hand),ECC_Visibility,Query) && Hit.GetComponent()==Point.Selected.Get();
}

void FManorCropStation::Select(const FHitResult& Hit,ACharacter& Player,const Manor::Session& Game,
    const Manor::Ecology& Yard)
{
    using Use=Manor::FieldUse;
    using K=Manor::FieldItem::Kind;
    Cancel();
    auto* M=Cast<UStaticMeshComponent>(Hit.GetComponent());
    if (!Enabled || !M || !Owns(Hit.GetActor()) || !Intact()) return;
    const auto H=Game.FieldHand;
    Manor::FieldTarget T;
    if (M==Tap.Get() && H.Type==K::Can)
    {
        const auto* Held=Find(H);
        if (!Held) return;
        T={Use::Fill,H,-1,Held->Grip};
    }
    for (int I=0;I<Stock.Beds;++I)
        if (Beds[I].Soil.Get()==M) T={H.Type==K::Can ? Use::Pour : Use::Sow,H,I};
    for (int I=0;I<Stock.Cans;++I)
    {
        const auto& Tool=Tools[I];
        if (Tool.Can.Part.Get()==M) T={Use::Lift,{K::Can,I}};
        if (Tool.Rest.Get()==M) T={Use::Return,{K::Can,I}};
    }
    for (int I=0;I<Stock.Lots;++I)
    {
        const auto& Lot=Stock.Seeds[I];
        const auto& TrayParts=Trays[I];
        if (TrayParts.Rest.Get()==M && H.Index==I && (H.Type==K::Seed || H.Type==K::Produce))
            T={Use::Return,H};
        if (TrayParts.Seed.Part.Get()==M)
            T={Lot.Bed<0 ? Use::Lift : Use::Cover,{K::Seed,I},Lot.Bed};
        for (int J=0;J<Lot.Slots();++J)
            if (TrayParts.Fruit[J].Part.Get()==M)
                T={Lot.Rank(J)<Lot.Picked ? Use::Lift : Use::Pick,{K::Produce,I,J},Lot.Bed};
    }
    if (!Stock.Can(T,Game,Yard)) return;
    Point.Select(Player,*M,Hit.ImpactPoint);
    Work.Begin(T,Game,Yard,Stock,Touch(Player,Game,T,Yard));
}

void FManorCropStation::Hold(ACharacter& Player,Manor::Session& Game,Manor::Ecology& Yard)
{
    if (Work.Target.Use==Manor::FieldUse::None) return;
    if (Work.Continue(Game,Yard,Stock,Touch(Player,Game,Work.Target,Yard)))
    {
        Displayed=-1;
        Update(Game,Yard);
    }
}
