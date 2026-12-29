#pragma once
#include "ManorService.h"

namespace Manor
{
// Additional N01 occupant. The legacy primary record still belongs to Family.
struct ResidentShift : ResidentDay
{
    int Stop=0;
    float Rest=Service::Duration[0];

    static constexpr int Progress=Needs::Fields+Needs::DigestionFields;
    static constexpr int Fields=Progress+ProgressFields+3;
    void Write(float* Out) const
    {
        Resident.Store(Out);
        Resident.StoreDigestion(Out+Needs::Fields);
        StoreProgress(Out+Progress);
        Out[Fields-3]=Resident.HandsSoiled ? 1.f : 0.f;
        Out[Fields-2]=float(Stop);
        Out[Fields-1]=Rest;
    }

    bool Read(const float* In,int Size,const Session& S)
    {
        if (!In || Size!=Fields) return false;
        const float Dirty=In[Fields-3], Index=In[Fields-2], Left=In[Fields-1];
        if (!(Dirty==0 || Dirty==1) || !(Index>=0 && Index<Service::Errands && int(Index)==Index &&
            Left>0 && Left<=Service::Duration[int(Index)])) return false;
        ResidentShift Saved;
        if (!Saved.Resident.Read(In) || !Saved.Resident.ReadDigestion(In+Needs::Fields) ||
            !Saved.ReadProgress(In+Progress,S.Home,S.Day) || Saved.Task==Occupation::Toilet) return false;
        Saved.Resident.HandsSoiled=Dirty==1;
        Saved.Stop=int(Index);
        Saved.Rest=Left;
        *this=Saved;
        return true;
    }
};
}
