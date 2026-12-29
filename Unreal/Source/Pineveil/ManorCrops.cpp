#include "ManorCrops.h"

namespace Manor
{
int WateringCan::Draw(const Ecology& Source,const Session& S,const GripSpec& Empty) const
{
    if (!(Source.Cistern>0 && Source.Cistern<=Ecology::CisternCapacity) || Water<0 || Capacity<=Water) return 0;
    // Litres ↔ millilitres can round 1.001 L down to 1000.999... ml.
    const int Available=int(Source.Cistern*1000+1.e-9);
    const int Space=Capacity-Water;
    // Water only, one gram per ml. Both existing water and the empty tool
    // count against this particular hand's limit at the instant of transfer.
    const int Total=Water+(Space<Available ? Space : Available);
    const int Held=S.PlayerFit.PayloadGrams(Empty,Total,S.Day,S.Home.Player.Fatigue);
    return Held>Water ? Held-Water : 0;
}

int Cultivation::Living(int Bed) const
{
    for (int I=0;I<Lots;++I) if (Seeds[I].Live() && Seeds[I].Bed==Bed) return I;
    return -1;
}

void Cultivation::Grow(const OutdoorAir& Weather)
{
    for (int I=0;I<Beds;++I)
    {
        if (Plots[I].Covered) continue;
        auto Local=Weather;
        Local.Rain*=Plots[I].Exposure;
        Plots[I].Root.Soak(Local);
    }
    for (int I=0;I<Lots;++I)
    {
        const auto& Lot=Seeds[I];
        if (!Lot.Live()) continue;
        auto& Plot=Plots[Lot.Bed];
        if (!Plot.Covered) continue;
        auto Local=Weather;
        Local.Rain*=Plot.Exposure;
        Plot.Root.Grow(Lot.Kind,Local);
    }
}

bool Cultivation::OnTray(FieldItem Item) const
{
    using K=FieldItem::Kind;
    if (Item.Index<0) return false;
    if (Item.Type==K::Can) return Item.Index<Cans && !Item.Slot;
    if (Item.Index>=Lots) return false;
    const auto& Lot=Seeds[Item.Index];
    if (Item.Type==K::Seed) return !Item.Slot && Lot.Bed<0;
    return Item.Type==K::Produce && Lot.ValidSlot(Item.Slot) && Lot.Rank(Item.Slot)<Lot.Picked;
}

bool Cultivation::Can(const FieldTarget& T,const Session& S,const Ecology& Yard) const
{
    using K=FieldItem::Kind;
    const auto H=S.FieldHand;
    if (!S.Playing || S.Home.Helping || S.Player.Moving || S.Location==Place::Hand || S.Dishes.Held()>=0 ||
        Yard.Through!=(S.Day-1)*1440LL+int(S.Minute)) return false;
    const bool Empty=H.Type==K::Empty;
    if (!Empty && !OnTray(H)) return false;
    if (T.Use==FieldUse::Lift) return Empty && OnTray(T.Item);
    if (T.Use==FieldUse::Return) return !Empty && H.Matches(T.Item);
    if (T.Use==FieldUse::Fill)
        return H.Type==K::Can && H.Matches(T.Item) && Tools[H.Index].Draw(Yard,S,T.Tare)>0;
    if (T.Bed<0 || T.Bed>=Beds) return false;
    const auto& Plot=Plots[T.Bed];
    const int I=Living(T.Bed);
    if (T.Use==FieldUse::Sow) return I<0 && H.Type==K::Seed && H.Matches(T.Item);
    if (I<0) return false;
    if (T.Use==FieldUse::Cover)
        return Empty && !Plot.Covered && T.Item.Matches({K::Seed,I,0});
    if (!Plot.Covered) return false;
    if (T.Use==FieldUse::Pour) return H.Type==K::Can && H.Matches(T.Item) && Tools[H.Index].Water>0 &&
        Plot.Root.Moisture<100 && Plot.FullDose>0;
    const auto& Lot=Seeds[I];
    return T.Use==FieldUse::Pick && Empty && T.Item.Type==K::Produce && I==T.Item.Index &&
        Lot.ValidSlot(T.Item.Slot) && Lot.Rank(T.Item.Slot)==Lot.Picked && Plot.Root.Growth==100;
}

bool Cultivation::Finish(const FieldTarget& T,Session& S,Ecology& Yard)
{
    if (!Can(T,S,Yard)) return false;
    const int I=T.Item.Index;
    switch (T.Use)
    {
    case FieldUse::Lift: S.FieldHand=T.Item; break;
    case FieldUse::Return: S.FieldHand={}; break;
    case FieldUse::Sow:
        Seeds[I].Bed=T.Bed;
        S.FieldHand={};
        break;
    case FieldUse::Cover: Plots[T.Bed].Covered=true; break;
    case FieldUse::Pick:
    {
        auto& Plot=Plots[T.Bed];
        auto& Lot=Seeds[I];
        ++Lot.Picked;
        S.FieldHand=T.Item;
        // Preserve the three farm trusses (slots 1, 0, 2) and their
        // distinct ripening intervals. Greens leave the bed in one piece.
        Plot.Root.Growth=Lot.Live() ? (Lot.Picked==1 ? 83 : 68) : 0;
        if (!Lot.Live()) { Plot.Covered=false; Plot.Root.Chill=0; }
        break;
    }
    case FieldUse::Fill:
    {
        auto& Jar=Tools[I];
        const int Transfer=Jar.Draw(Yard,S,T.Tare);
        Jar.Water+=Transfer;
        Yard.Cistern-=Transfer/1000.;
        if (Yard.Cistern<=0) { Yard.Cistern=0; Yard.Valve=false; }
        break;
    }
    case FieldUse::Pour:
        return Ecology::Irrigate(Plots[T.Bed].Root,Tools[I].Water,Plots[T.Bed].FullDose);
    default: return false;
    }
    return true;
}

bool FieldWork::Begin(FieldTarget What,const Session& S,const Ecology& Yard,const Cultivation& Stock,bool Contact)
{
    Cancel();
    if (!Contact || !Stock.Can(What,S,Yard)) return false;
    Target=What;
    Before=S.FieldHand;
    Started=S.Minute;
    Day=S.Day;
    return true;
}

bool FieldWork::Due(const Session& S) const
{
    const double Minutes=Target.Use==FieldUse::Pick ? 1. : Target.Use==FieldUse::Sow ? .25 : .5;
    return S.Minute-Started>=Minutes;
}

bool FieldWork::Continue(Session& S,Ecology& Yard,Cultivation& Stock,bool Contact)
{
    if (Target.Use==FieldUse::None) return false;
    if (!Contact || S.Day!=Day || S.Minute<Started || !Before.Matches(S.FieldHand) || !Stock.Can(Target,S,Yard))
    {
        Cancel();
        return false;
    }
    if (!Due(S)) return false;
    const auto Completed=Target;
    Cancel();
    return Stock.Finish(Completed,S,Yard);
}
}
