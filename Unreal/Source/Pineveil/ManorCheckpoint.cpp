#include "ManorSession.h"

namespace Manor
{
// Version 1 keeps the final field reserved. Rebuild paths on load, never replay an
// interrupted input. The previous anchor remains valid while the cup is held.
void Session::Store(float (&Data)[Fields]) const
{
    // A double just below the next minute can round to 1 in a float.
    // Keep it in the original minute, including the last minute of a day.
    constexpr float LastFraction=0x1.fffffep-1f;
    const float Fraction=Min(float(Minute-int(Minute)),LastFraction);
    const float Snapshot[]={
        Version,Player.Feet.X,Player.Feet.Y,Player.Facing.X,Player.Facing.Y,Player.Travel,
        Father.Feet.X,Father.Feet.Y,Father.Facing.X,Father.Facing.Y,Father.Travel,
        float(Stop),Rest,Door?1.f:0.f,Opening,float(Location),Cup.X,Cup.Y,
        float(Day),float(int(Minute)),Fraction,0
    };
    static_assert(sizeof(Snapshot)==sizeof(Data));
    for (int I=0; I<Fields; ++I) Data[I]=Snapshot[I];
}

bool Session::Restore(const float (&Data)[Fields])
{
    for (float Value : Data) if (!(Value>=-100000000 && Value<=100000000)) return false;
    if (Data[0]!=Version || Data[21]!=0) return false;
    if (Data[11]!=int(Data[11]) || Data[11]<0 || Data[11]>=VisitCount ||
        Data[12]<0 || Data[12]>14 || (Data[13]!=0 && Data[13]!=1) || Data[14]<0 || Data[14]>1 ||
        Data[15]!=int(Data[15]) || Data[15]<0 || Data[15]>2 || Data[18]<1 || Data[18]!=int(Data[18]) ||
        Data[19]<0 || Data[19]>=1440 || Data[19]!=int(Data[19]) || Data[20]<0 || Data[20]>=1) return false;
    Session Loaded;
    Loaded.Start();
    Loaded.Player={{Data[1],Data[2]},{Data[3],Data[4]},Data[5]};
    Loaded.Father={{Data[6],Data[7]},{Data[8],Data[9]},Data[10]};
    Loaded.Stop=int(Data[11]);
    Loaded.Rest=Data[12];
    Loaded.Door=Data[13]!=0;
    Loaded.Opening=Data[14];
    Loaded.Location=Place(unsigned(Data[15]));
    Loaded.Cup={Data[16],Data[17]};
    Loaded.Day=int(Data[18]);
    Loaded.Minute=double(Data[19])+Data[20];
    const Walker Both[]={Loaded.Player,Loaded.Father};
    for (const Walker& Who : Both)
        if (!Walkable(Who.Feet,Loaded.Passable()) || Who.Travel<0 ||
            Who.Facing.Length()<.99f || Who.Facing.Length()>1.01f) return false;
    const bool AtTable=Distance(Loaded.Cup,Table)<=.01f;
    if (Loaded.Location==Place::Tabletop && !AtTable) return false;
    if (Loaded.Location==Place::Ground && AtTable) return false;
    if (!AtTable && !Walkable(Loaded.Cup,false)) return false;
    *this=Loaded;
    return true;
}
}
