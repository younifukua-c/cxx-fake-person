#include "ManorCrops.h"

namespace Manor
{
namespace
{
bool Natural(double N,int Upper) { return N>=0 && N<=Upper && N==int(N); }
}

bool Cultivation::Valid(FieldItem Held) const
{
    if (Beds<=0 || Beds>MaxBeds || Lots<0 || Lots>MaxLots || Cans<0 || Cans>MaxCans) return false;
    int Active[MaxBeds]{};
    for (int I=0;I<Lots;++I)
    {
        const auto& Lot=Seeds[I];
        if ((Lot.Kind!=Plant::Tomato && Lot.Kind!=Plant::Greens) ||
            Lot.Bed< -1 || Lot.Bed>=Beds || Lot.Picked<0 || Lot.Picked>Lot.Slots() ||
            (Lot.Bed<0 && Lot.Picked)) return false;
        if (Lot.Live() && ++Active[Lot.Bed]!=1) return false;
    }
    for (int I=0;I<Beds;++I)
    {
        const auto& P=Plots[I];
        const auto& Root=P.Root;
        if (P.FullDose<=0 || !(P.Exposure>=0 && P.Exposure<=1) ||
            !(Root.Moisture>=0 && Root.Moisture<=100 && Root.Growth>=0 && Root.Growth<=100 &&
            Root.Chill>=0 && Root.Chill<=1) || (P.Covered && !Active[I]) ||
            (!P.Covered && (Root.Growth || Root.Chill))) return false;
        const int Live=Living(I);
        if (Live>=0 && Seeds[Live].Picked && !P.Covered) return false;
    }
    for (int I=0;I<Cans;++I)
        if (Tools[I].Capacity<=0 || Tools[I].Water<0 || Tools[I].Water>Tools[I].Capacity) return false;
    return Held.Matches({}) || OnTray(Held);
}

bool Cultivation::Write(double* Out,int Count,FieldItem Held) const
{
    if (!Out || !Valid(Held) || Count!=Fields()) return false;
    *Out++=int(Held.Type);
    *Out++=Held.Index;
    *Out++=Held.Slot;
    for (int I=0;I<Beds;++I)
    {
        const auto& P=Plots[I];
        *Out++=P.Covered;
        *Out++=P.Root.Moisture;
        *Out++=P.Root.Growth;
        *Out++=P.Root.Chill;
    }
    for (int I=0;I<Lots;++I)
    {
        *Out++=Seeds[I].Bed+1;
        *Out++=Seeds[I].Picked;
    }
    for (int I=0;I<Cans;++I) *Out++=Tools[I].Water;
    return true;
}

// Candidate is derived from the verified immutable kit, never an item
// count claimed by a save. Every mutable field is replaced before commit.
bool Cultivation::Read(const double* V,int Count,FieldItem& Held)
{
    if (!V || Beds<=0 || Beds>MaxBeds || Lots<0 || Lots>MaxLots || Cans<0 || Cans>MaxCans ||
        Count!=Fields() || !Natural(V[0],int(FieldItem::Kind::Produce)) ||
        !Natural(V[1],MaxLots-1) || !Natural(V[2],2)) return false;
    const FieldItem Grip{FieldItem::Kind(int(V[0])),int(V[1]),int(V[2])};
    V+=3;
    auto Next=*this;
    for (int I=0;I<Beds;++I,V+=4)
    {
        if (!Natural(V[0],1)) return false;
        Next.Plots[I].Covered=V[0]!=0;
        Next.Plots[I].Root={V[1],V[2],V[3]};
    }
    for (int I=0;I<Lots;++I,V+=2)
    {
        if (!Natural(V[0],Beds) || !Natural(V[1],3)) return false;
        Next.Seeds[I].Bed=int(V[0])-1;
        Next.Seeds[I].Picked=int(V[1]);
    }
    for (int I=0;I<Cans;++I,++V)
    {
        if (!Natural(*V,Tools[I].Capacity)) return false;
        Next.Tools[I].Water=int(*V);
    }
    if (!Next.Valid(Grip)) return false;
    *this=Next;
    Held=Grip;
    return true;
}
}
