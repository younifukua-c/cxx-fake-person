#include "ManorFloor.h"

namespace Manor
{
namespace
{
// Walkable strips around the fixed dining chairs, bookcase, desk and porch.
// This footprint is specific to Dusk, not the refurnished browser prototype.
struct Strip
{
    float Left, Top, Right, Bottom;
    bool Contains(Point P) const
    {
        return P.X >= Left && P.X <= Right && P.Y >= Top && P.Y <= Bottom;
    }
    // Intersect the full segment with this patch. Sampling every few cm
    // can miss a corner and choose a route that the next footstep rejects.
    bool Clip(Point P,Point D,float& Enter,float& Exit) const
    {
        auto Axis=[&](float X,float Step,float Low,float High)
        {
            if (Step==0) return X>=Low && X<=High;
            const float A=(Low-X)/Step, B=(High-X)/Step;
            Enter=Max(Enter,Min(A,B));
            Exit=Min(Exit,Max(A,B));
            return Enter<=Exit;
        };
        return Axis(P.X,D.X,Left,Right) && Axis(P.Y,D.Y,Top,Bottom);
    }
};
constexpr Strip Room[] = {
    {638,689,704,798}, {630,738,898,813}, {768,766,839,1164},
    {696,1056,838,1240}, {556,1180,905,1246}, {766,1174,1072,1262},
    {973,1194,1100,1303}, {1072,1280,1118,1350}
};
constexpr Strip Yard[] = {
    {1095,1338,1144,1412}, {1110,1388,1200,1470},
    {1142,1426,1230,1638}, {1062,1588,1462,1796},
    {1320,1472,1665,1728}, {1385,1230,1526,1606},
    {1489,1340,1642,1532}, {1605,1490,1820,1556}
};
constexpr Point Links[] = {
    {667,778},DiningAisle,{809,1090},{813,1197},{1030,1219},HandleInside,Sill,
    HandleOutside,{1132,1400},{1164,1450},{1162,1611},{1420,1620},{1418,1518},
    {1505,1390},{1609,1518},{1632,1522}
};
float DoorDepth(Point P) { return P.Y - Sill.Y + .46f*(P.X-Sill.X); }
}

bool Outside(Point P) { return P.X > 1300 || DoorDepth(P) >= 0; }

float Height(Point P)
{
    if (P.X > 1300) return -16.8f;
    const float T = Min(1, Max(0, (P.Y-1451+.46f*(P.X-1164))/82));
    return -16.8f*T*T*(3-2*T);
}

bool Walkable(Point P, bool DoorOpen)
{
    if (!DoorOpen && P.X < 1300 && DoorDepth(P)>-14 && DoorDepth(P)<14) return false;
    for (auto Area : Room) if (Area.Contains(P)) return true;
    for (auto Area : Yard) if (Area.Contains(P)) return true;
    return false;
}

bool Clear(Point From, Point To, bool DoorOpen)
{
    if (!Walkable(From,DoorOpen) || !Walkable(To,DoorOpen)) return false;
    if (!DoorOpen && Outside(From) != Outside(To)) return false;
    const Point Delta = To-From;
    float End=0;
    while (End<1)
    {
        const float Before=End;
        auto Extend=[&](Strip Area)
        {
            float A=0,B=1;
            if (Area.Clip(From,Delta,A,B) && A<=End) End=Max(End,B);
        };
        for (auto Area : Room) Extend(Area);
        for (auto Area : Yard) Extend(Area);
        if (End==Before) return false;
    }
    return true;
}

bool NextBend(Point From, Point To, bool DoorOpen, Point& Bend)
{
    if (!Walkable(To,DoorOpen) || (!DoorOpen && Outside(From)!=Outside(To))) return false;
    if (Clear(From,To,DoorOpen)) { Bend=To; return true; }
    constexpr int Count = sizeof(Links)/sizeof(Links[0]);
    constexpr float Infinity = 1.e8f;
    float Cost[Count];
    int Next[Count]{};
    bool Done[Count]{};
    for (int I=0; I<Count; ++I)
        Cost[I] = Clear(Links[I],To,DoorOpen) ? Distance(Links[I],To) : Infinity;
    float Best = Infinity;
    int Start = -1;
    for (int Step=0; Step<Count; ++Step)
    {
        int J = -1;
        for (int I=0; I<Count; ++I)
            if (!Done[I] && Cost[I]<Infinity && (J<0 || Cost[I]<Cost[J])) J=I;
        if (J<0 || Cost[J]>=Best) break;
        Done[J]=true;
        const float Total=Cost[J]+Distance(From,Links[J]);
        if (Total<Best && Clear(From,Links[J],DoorOpen)) { Best=Total; Start=J; }
        for (int I=0; I<Count; ++I)
        {
            if (Done[I]) continue;
            const float Option=Cost[J]+Distance(Links[I],Links[J]);
            if (Option<Cost[I] && Clear(Links[I],Links[J],DoorOpen))
            {
                Cost[I]=Option;
                Next[I]=J+1;
            }
        }
    }
    if (Start<0) return false;
    if (Distance(From,Links[Start])<.1f && Next[Start]) Start=Next[Start]-1;
    Bend=Links[Start];
    return true;
}
}
