#pragma once
#include "ManorFloor.h"

// Measured Dusk wall axes in cm. Gaps describe paired pocket leaves. Both
// room traces and the assembled UE components consume these same lengths.
namespace Manor
{
struct Wall
{
    Point A,B;
    float Offset=0;
    Point Axis() const { return (B-A).Unit(); }
    Point Normal() const { const Point U=Axis(); return {-U.Y,U.X}; }
    float Length() const { return Distance(A,B); }
    float Middle() const { return Length()*.5f+Offset; }
    Point At(float Along,float Side=0) const { return A+Axis()*Along+Normal()*Side; }
    Point Local(Point P) const
    {
        const Point D=P-A,U=Axis();
        return {D.X*U.X+D.Y*U.Y,D.Y*U.X-D.X*U.Y};
    }
};

namespace Rooms
{
inline constexpr int Main=0, Second=1, Bath=2, Count=3;
inline constexpr float HalfGap=49, Travel=42, HalfWall=6, Height=204, Grip=96;
inline constexpr Wall Runs[]={
    {{484,545},{492,785}},             // return to the existing angled wall
    {{814,382},{938,638},42},         // replaces the Landing half-wall
    {{949,630},{949,838}},
    {{492,785},{522,770}},
    {{938,638},{1135,566}},           // back of the washroom
    {{949,838},{1231,838}},
    {{1231,838},{1231,681}},
    {{1135,566},{1231,681}},
    {{759,280},{814,382}},
    {{401,383},{484,545}},
    {{938,638},{949,638}}
};
inline constexpr int Total=sizeof(Runs)/sizeof(Runs[0]);
inline Point Threshold(int I) { return Runs[I].At(Runs[I].Middle()); }
inline Point GripAt(int I,float Open) { return Runs[I].At(Runs[I].Middle()-Travel*Open-5); }
inline Point Approach(int I,int Side)
{
    // Pass the foot end of the bed rather than aiming at its near corner.
    return Runs[I].At(Runs[I].Middle()+(I==Second?18.f:0.f),Side*42.f);
}
inline bool InBath(Point P) { return P.X>949 && P.X<1231 && P.Y<838 && Runs[4].Local(P).Y>0; }
inline bool InTrack(int I,Point P)
{
    const Point At=Runs[I].Local(P);
    return At.X>Runs[I].Middle()-HalfGap-24 && At.X<Runs[I].Middle()+HalfGap+24 &&
        At.Y>-27 && At.Y<27;
}
// A slab interval in the wall's local coordinates, including both jambs.
// Radius zero is sight. Movement uses the same interval expanded by body radius.
inline bool Crosses(int I,Point From,Point To,float Radius,float Open)
{
    const Wall& W=Runs[I];
    const Point P=W.Local(From),D=W.Local(To)-P;
    const float Depth=HalfWall+Radius;
    float Lo=0,Hi=1;
    if (D.Y==0)
    {
        if (P.Y < -Depth || P.Y > Depth) return false;
    }
    else
    {
        const float A=(-Depth-P.Y)/D.Y,B=(Depth-P.Y)/D.Y;
        Lo=Max(0,Min(A,B)); Hi=Min(1,Max(A,B));
        if (Lo>Hi) return false;
    }
    const float A=P.X+Lo*D.X,B=P.X+Hi*D.X;
    const float Left=Min(A,B),Right=Max(A,B);
    if (Right < -Radius || Left > W.Length()+Radius) return false;
    if (I>=Count) return true;
    const float Gap=Travel*Open-Radius;
    return Left<=W.Middle()-Gap || Right>=W.Middle()+Gap;
}
inline int Obstacle(const Survey& Map,Point A,Point B,float Radius=0)
{
    if (Map.Divided)
        for (int I=0; I<Total; ++I)
            if (Crosses(I,A,B,Radius,I<Count?Map.Gap[I]:0)) return I;
    return -1;
}
}
}
