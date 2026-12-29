#include "ManorCropStation.h"
#include "Components/SkeletalMeshComponent.h"
#include "Materials/MaterialInstanceDynamic.h"

namespace
{
using CropKind=Manor::FieldItem::Kind;
using CropItem=Manor::FieldItem;

void DisplayPart(UStaticMeshComponent& Part,bool Show,bool Query)
{
    if (Part.bHiddenInGame==Show) Part.SetHiddenInGame(!Show);
    const auto Mode=Show && Query ? ECollisionEnabled::QueryOnly : ECollisionEnabled::NoCollision;
    if (Part.GetCollisionEnabled()!=Mode) Part.SetCollisionEnabled(Mode);
}
}

void FManorCropStation::Portable::Align(FTransform Origin,const FTransform& Destination) const
{
    Origin.RemoveScaling();
    auto Goal=Destination;
    Goal.RemoveScaling();
    const auto DestinationPose=Origin.Inverse()*Goal;
    if (!Part->GetComponentTransform().Equals(DestinationPose)) Part->SetWorldTransform(DestinationPose);
}

const FManorCropStation::Portable* FManorCropStation::Find(CropItem What) const
{
    if (What.Type==CropKind::Can && Tools.IsValidIndex(What.Index)) return &Tools[What.Index].Can;
    if (!Trays.IsValidIndex(What.Index)) return nullptr;
    if (What.Type==CropKind::Seed) return &Trays[What.Index].Seed;
    if (What.Type==CropKind::Produce && Stock.Seeds[What.Index].ValidSlot(What.Slot)) return &Trays[What.Index].Fruit[What.Slot];
    return nullptr;
}

bool FManorCropStation::Intact() const
{
    if (!Kit.IsValid() || !Holder.IsValid() || (Stock.Cans && !Tap.IsValid())) return false;
    for (const auto& B : Beds)
        if (!B.Soil.IsValid() || !B.Vine.IsValid() || !B.TomatoShoot.IsValid() || !B.GreenShoot.IsValid()) return false;
    for (int I=0;I<Stock.Lots;++I)
    {
        const auto& T=Trays[I];
        if (!T.Rest.IsValid() || !T.Seed.Part.IsValid()) return false;
        for (int J=0;J<Stock.Seeds[I].Slots();++J) if (!T.Fruit[J].Part.IsValid()) return false;
    }
    for (const auto& T : Tools) if (!T.Rest.IsValid() || !T.Can.Part.IsValid()) return false;
    return true;
}

void FManorCropStation::Display(const Manor::Session& Game)
{
    if (!Intact()) return;
    const auto Held=Game.FieldHand;
    for (int I=0;I<Stock.Beds;++I)
    {
        auto& B=Beds[I];
        const int Lot=Stock.Living(I);
        const bool Show=Enabled && Lot>=0 && Stock.Plots[I].Covered;
        const bool Vine=Show && Stock.Seeds[Lot].Kind==Manor::Plant::Tomato;
        const double Growth=Stock.Plots[I].Root.Growth;
        DisplayPart(*B.TomatoShoot.Get(),Vine && Growth>2 && Growth<=42,false);
        DisplayPart(*B.GreenShoot.Get(),Show && !Vine && Growth>2 && Growth<100,false);
        DisplayPart(*B.Vine.Get(),Vine && Growth>42,false);
    }
    for (int I=0;I<Stock.Lots;++I)
    {
        const auto& T=Trays[I];
        const auto& Lot=Stock.Seeds[I];
        const bool Live=Enabled && Lot.Live();
        const bool Free=Enabled && Lot.Bed<0;
        const bool Sown=Live && !Stock.Plots[Lot.Bed].Covered;
        const bool SeedHeld=Held.Matches({CropKind::Seed,I});
        if (Sown) T.Seed.Align(TEXT("Grip"),Beds[Lot.Bed].Soil->GetSocketTransform(TEXT("Sow")));
        else if (Free && !SeedHeld) T.Seed.Part->SetWorldTransform(T.Seed.Home);
        DisplayPart(*T.Seed.Part.Get(),Free || Sown,!SeedHeld);
        for (int J=0;J<Lot.Slots();++J)
        {
            const auto& Fruit=T.Fruit[J];
            const bool Taken=Enabled && Lot.Rank(J)<Lot.Picked;
            const bool Carried=Held.Matches({CropKind::Produce,I,J});
            const bool Tomato=Lot.Kind==Manor::Plant::Tomato;
            const double Growth=Live ? Stock.Plots[Lot.Bed].Root.Growth : 0;
            const bool Growing=Live && !Taken && (Tomato ? Growth>42 : Growth==100);
            const bool Ripe=Growing && Lot.Rank(J)==Lot.Picked && Growth==100;
            if (Growing)
            {
                const auto& B=Beds[Lot.Bed];
                Fruit.Align(TEXT("Stem"),Tomato ? B.Vine->GetSocketTransform(FName(*FString::Printf(TEXT("Fruit%d"),J))) :
                    B.Soil->GetSocketTransform(TEXT("Sow")));
            }
            if (Fruit.Material.IsValid())
                Fruit.Material->SetScalarParameterValue(TEXT("Ripeness"),(Ripe || Taken)?1.f:0.f);
            if (Taken && !Carried) Fruit.Part->SetWorldTransform(Fruit.Home);
            DisplayPart(*Fruit.Part.Get(),Growing || Taken,!Carried);
        }
    }
    for (int I=0;I<Stock.Cans;++I)
    {
        const bool Carry=Held.Matches({CropKind::Can,I});
        const auto& Can=Tools[I].Can;
        if (!Carry) Can.Part->SetWorldTransform(Tools[I].RestPose());
        DisplayPart(*Can.Part.Get(),Enabled,!Carry);
    }
}

void FManorCropStation::Update(const Manor::Session& Game,const Manor::Ecology& Yard)
{
    if (!Enabled || !Holder.IsValid()) return;
    if (Displayed!=Yard.Through)
    {
        Display(Game);
        Displayed=Yard.Through;
    }
    if (Game.FieldHand.Type==CropKind::Empty) return;
    const auto Contact=HandContact(*Holder.Get(),Game);
    if (Contact.IsSet() && Contact->Held)
        Find(Contact->Item)->Align(Contact->GripLocal,Holder->GetSocketTransform(Contact->Hand));
}

bool FManorCropStation::Store(const Manor::Session& Game,FString& Id,TArray<double>& Values) const
{
    if (!Enabled) return Game.FieldHand.Type==CropKind::Empty;
    if (!Intact()) return false;
    Id=Layout;
    Values.SetNumUninitialized(Stock.Fields());
    return Stock.Write(Values.GetData(),Values.Num(),Game.FieldHand);
}

bool FManorCropStation::Read(const FString& Id,const TArray<double>& Values,Manor::Session& Saved,Manor::Cultivation& Next) const
{
    if (Id.IsEmpty()) return Values.IsEmpty();
    if (!Intact() || Id!=Layout) return false;
    Next=Stock;
    return Next.Read(Values.GetData(),Values.Num(),Saved.FieldHand);
}

void FManorCropStation::Restore(bool Present,const Manor::Cultivation& Next,const Manor::Session& Game)
{
    Cancel();
    Enabled=Present;
    if (Present) Stock=Next;
    Displayed=-1;
    Display(Game);
}
