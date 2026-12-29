#include "ManorWeather.h"
#include "ManorSession.h"
#if !defined(__clang__)
#include <cmath>
#endif

namespace Manor
{
namespace
{
double Wave(double Angle)
{
#if defined(__clang__)
    return __builtin_cos(Angle);
#else
    return std::cos(Angle);
#endif
}
constexpr double Pi=3.141592653589793;
void Digit(unsigned& N,unsigned I)
{
    if (I>=10) Digit(N,I/10);
    N=(N^('0'+I%10))*16777619u;
}
void Text(unsigned& N,const char* Key)
{
    for (; *Key; ++Key) N=(N^unsigned(*Key))*16777619u;
}
double Curve(double T) { return T<=0 ? 0 : T>=1 ? 1 : T*T*(3-2*T); }
double Shower(double Time,double From,double Until,double Ramp)
{
    const double Left=Time-From,Right=Until-Time;
    return Curve((Left<Right?Left:Right)/Ramp);
}
Front Forecast(unsigned Seed,int Day,int Month)
{
    if (Day%2) return Front::Normal;
    const int Turn=Day/2-1;
    struct Card { Front Type; const char* Id; };
    constexpr Card Deck[]={{Front::Leak,"leak"},{Front::Frost,"frost"},{Front::Flood,"flood"}};
    double Scores[3];
    for (int I=0; I<3; ++I) Scores[I]=FarmDraw(Seed,"weather",Turn/3,Deck[I].Id);
    for (int I=0; I<3; ++I)
    {
        int Rank=0;
        for (int J=0; J<3; ++J)
            Rank+=Scores[J]<Scores[I] || (Scores[J]==Scores[I] && J<I);
        if (Rank!=Turn%3) continue;
        if (Deck[I].Type==Front::Frost && Month>=5 && Month<=9) return Front::Normal;
        return Deck[I].Type;
    }
    return Front::Normal;
}
}

double FarmDraw(unsigned Seed,const char* Channel,unsigned Index,const char* Detail,int Day)
{
    unsigned N=2166136261u;
    Digit(N,Seed);
    Text(N,"/");
    Text(N,Channel);
    Text(N,"/");
    Digit(N,Index);
    if (Detail) { Text(N,"/"); Text(N,Detail); }
    if (Day>0) { Text(N,"/"); Digit(N,Day); }
    N=(N^(N>>16))*0x7feb352du;
    N=(N^(N>>15))*0x846ca68bu;
    return (N^(N>>16))/4294967296.;
}

OutdoorDay Outdoors(unsigned Seed,int Day)
{
    const int Month=Date(Day).Month;
    // October 1, January 15, April 15, July 15. As with SunAt, the
    // December/January transition is inside a span, never a reset.
    struct Normal { int Offset; double Mean, Range, Moisture; };
    constexpr Normal Year[]={{0,10,7,.77},{106,-3,5,.83},{196,12,6,.72},{287,25,6,.66},{365,10,7,.77}};
    const int Offset=(Day-1)%365;
    int I=0;
    while (I<3 && Offset>=Year[I+1].Offset) ++I;
    const auto A=Year[I],B=Year[I+1];
    const double Mix=Curve(double(Offset-A.Offset)/(B.Offset-A.Offset));
    const double Start=Day==1 ? 1241 : FarmDraw(Seed,"showers",Day)>.44 ? -1 : 345+884*FarmDraw(Seed,"front",Day);
    return {Quarter((Month/3)%4),Forecast(Seed,Day,Month),A.Mean+Mix*(B.Mean-A.Mean),
        A.Range+Mix*(B.Range-A.Range),A.Moisture+Mix*(B.Moisture-A.Moisture),Start};
}

OutdoorAir OutdoorDay::At(double Minute) const
{
    double Rain=0;
    if (Weather==Front::Leak || Weather==Front::Flood)
    {
        const double Band=Shower(Minute,510,795,50)+Shower(Minute,1060,1335,68);
        Rain=(Weather==Front::Flood?.34:.12)+Band*(.58+.10*Wave(Minute/9));
        if (Rain>1) Rain=1;
    }
    else if (Weather==Front::Normal && ShowerStart>=0)
    {
        Rain=ShowerStart==1241 ? Shower(Minute,1241,1253,4)*(.30+.06*Wave((Minute-1240)/5-Pi/2))
            : Shower(Minute,ShowerStart,ShowerStart+142,39)*(.32+.12*Wave(Minute/11-Pi/2));
    }
    const double Sun=Wave((Minute-870)*Pi/720);
    const double Cooling=Weather==Front::Frost ? 9 : Rain>.3 ? 3 : Rain*10;
    return {Mean+Range*Sun-Cooling,Humidity+(Rain*.33>.1?.1:Rain*.33)-.055*Sun,Rain};
}

double OutdoorAir::WetSurface(double Before,double Throughfall,double Drainage) const
{
    const double Warmth=Degrees<=0 ? 0 : Degrees>=30 ? 1 : Degrees/30;
    const double Drying=(.002+.004*Warmth)*(1-.65*Humidity)*Drainage;
    const double Next=Before+.24*Rain*Throughfall*(1-Before)-Drying*Before;
    return Next<0 ? 0 : Next>1 ? 1 : Next;
}

bool GroundCell::Contains(double X,double Y,unsigned Surface) const
{
    return Material==Surface && X>=Xcm && X<double(Xcm)+WidthCm &&
        Y>=Ycm && Y<double(Ycm)+WidthCm;
}

bool GroundCell::Settle(unsigned Seed,long long End)
{
    if (Through<0 || End<Through || End-Through>1440 || End/1440>=2147483647 ||
        WidthCm<=0 || !(Throughfall>=0 && Throughfall<=1) || !(Drainage>0 && Drainage<=4) ||
        !(Wetness>=0 && Wetness<=1)) return false;
    while (Through<End)
    {
        const OutdoorDay Sky=Outdoors(Seed,int(Through/1440)+1);
        int Minute=int(Through%1440);
        while (Through<End && Minute<1440)
        {
            Wetness=Sky.At(Minute+.5).WetSurface(Wetness,Throughfall,Drainage);
            ++Minute;
            ++Through;
        }
    }
    return true;
}

bool GroundCell::Sample(unsigned Seed,long long End,double X,double Y,unsigned Surface,double& Value)
{
    if (!Contains(X,Y,Surface) || !Settle(Seed,End)) return false;
    Value=Wetness;
    return true;
}
}
