#include "ManorFloor.h"
#include "ManorRooms.h"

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
float DoorDepth(Point P) { return P.Y - Sill.Y + .46f*(P.X-Sill.X); }

bool LeafBlocks(Point A,Point B,bool Open)
{
    auto Local=[&](Point P)
    {
        const float U=Entry::Across(P),V=Entry::Depth(P);
        return Open ? Point{-V,U} : Point{U,V};
    };
    const auto From=Local(A), Delta=Local(B)-From;
    constexpr float R=Entry::Radius+Entry::HalfTrim;
    const Strip Leaf{-R,-R,Entry::Width+R,R};
    const Strip Knobs{Entry::Knob-R,-31,Entry::Knob+R,31};
    // A walking elbow reaches beyond the foot capsule as the body turns
    // around the free end. Keep the clear width at the hinge unchanged.
    constexpr float Arm=36;
    const Strip Tip{Entry::Width-R,-Arm,Entry::Width+Arm,Arm};
    float Start=0,End=1;
    if (Open && Tip.Clip(From,Delta,Start,End)) return true;
    Start=0; End=1;
    if (Leaf.Clip(From,Delta,Start,End)) return true;
    Start=0; End=1;
    return Knobs.Clip(From,Delta,Start,End);
}
}

float Entry::Depth(Point P)
{
    const Point D=P-Hinge;
    return D.Y*Along.X-D.X*Along.Y;
}

float Entry::Across(Point P)
{
    const Point D=P-Hinge;
    return D.X*Along.X+D.Y*Along.Y;
}

bool Entry::Threshold(Point P)
{
    const float U=Across(P), V=Depth(P);
    return U>Radius && U<Width-Radius && V>=ApronOffset-ApronDepth/2 && V<=ApronOffset+ApronDepth/2;
}

bool Entry::Swept(Point P)
{
    return Across(P)>-31 && Depth(P)<31 && Distance(P,Hinge)<Width+Radius+HalfTrim+2;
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

bool Clear(Point From, Point To, bool DoorOpen, Survey Map)
{
    if (Map.Swinging && Entry::Swept(To) && !Entry::Swept(From)) return false;
    // The same solid leaf exists even when the walkable floor comes from
    // the offline fixture. Otherwise returning from the well cuts the panel.
    if (LeafBlocks(From,To,DoorOpen)) return false;
    if (Rooms::Obstacle(Map,From,To,Entry::Radius)>=0) return false;
    if (Map.Trace)
    {
        const bool A=Outside(From), B=Outside(To);
        if (A!=B)
        {
            if (!DoorOpen) return false;
            const float Span=DoorDepth(To)-DoorDepth(From);
            if (Span==0 || !Entry::Threshold(From+(To-From)*(-DoorDepth(From)/Span))) return false;
        }
        // Keep the surveyed yard perimeter until the landscape is navigable.
        if ((A || B) && !Clear(From,To,DoorOpen)) return false;
        return Map.Trace(Map.Owner,From,To);
    }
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

bool NextBend(Point From, Point To, bool DoorOpen, Point& Bend, Survey Map)
{
    if ((!Map.Trace && !Walkable(To,DoorOpen)) || (!DoorOpen && Outside(From)!=Outside(To))) return false;
    if (Clear(From,To,DoorOpen,Map)) { Bend=To; return true; }
    const Point PublicLinks[] = {
        {667,778},Map.Parts().Junction(),{809,1090},{813,1197},{1030,1219},HandleInside,Sill,
        HandleOutside,{1132,1400},{1164,1450},{1162,1611},{1420,1620},{1418,1518},
        {1505,1390},{1609,1518},{1632,1522},
        // Bends in the public passage around the office and the dining chairs.
        {650,783},{631,823},{632,949},{660,1005},{735,1120},
        {825,521},{770,486},Map.Parts().Rinse(),{752,758},{1076,1281}
    };
    constexpr int Public=sizeof(PublicLinks)/sizeof(PublicLinks[0]);
    constexpr Point Aisle[]={
        {806,641},{845,592},{533,715},{550,762},{564,813},{888,732},
        // Dusk service aisle curves around the end of Store_partition.
        // Each segment must still pass a full sweep and floor support test.
        {515,1394},{448,1437},{397,1435}
    };
    constexpr int Extra=sizeof(Aisle)/sizeof(Aisle[0]);
    constexpr int Capacity=Public+Extra+Rooms::Count*3;
    const int Count=Map.Divided ? Capacity : Public;
    Point Links[Capacity];
    for (int I=0; I<Public; ++I) Links[I]=PublicLinks[I];
    if (Map.Divided)
    {
        for (int I=0; I<Extra; ++I) Links[Public+I]=Aisle[I];
        for (int I=0; I<Rooms::Count; ++I)
            for (int Side=-1; Side<=1; ++Side)
                Links[Public+Extra+3*I+Side+1]=Rooms::Approach(I,Side);
    }
    constexpr float Infinity = 1.e8f;
    float Cost[Capacity];
    int Next[Capacity]{};
    bool Done[Capacity]{};
    for (int I=0; I<Count; ++I)
        Cost[I] = Clear(Links[I],To,DoorOpen,Map) ? Distance(Links[I],To) : Infinity;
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
        if (Total<Best && Clear(From,Links[J],DoorOpen,Map)) { Best=Total; Start=J; }
        for (int I=0; I<Count; ++I)
        {
            if (Done[I]) continue;
            const float Option=Cost[J]+Distance(Links[I],Links[J]);
            if (Option<Cost[I] && Clear(Links[I],Links[J],DoorOpen,Map))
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
