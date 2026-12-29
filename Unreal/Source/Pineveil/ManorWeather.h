#pragma once

namespace Manor
{
enum class Quarter { Winter, Spring, Summer, Autumn };
enum class Front { Normal, Leak, Frost, Flood };
struct OutdoorAir
{
    double Degrees, Humidity, Rain;
    double WetSurface(double Before,double Throughfall=1,double Drainage=1) const;
};

// Derived for the current Session day only. No clock or forecast in the save.
struct OutdoorDay
{
    Quarter Season;
    Front Weather;
    double Mean, Range, Humidity, ShowerStart;
    OutdoorAir At(double Minute) const;
};
OutdoorDay Outdoors(unsigned Seed,int Day);

// The physical support supplies its material ID, cell bounds in UE centimetres,
// rain transmission (0..1) and drying multiplier. No asset names or camera state.
struct GroundCell
{
    int Xcm, Ycm, WidthCm;
    unsigned Material;
    double Throughfall, Drainage;
    long long Through;
    double Wetness;

    bool Contains(double X,double Y,unsigned Surface) const;
    // Settle the old conditions before changing a roof or cutting a tree.
    // The caller schedules a boundary at least at day end for changed cells.
    bool Settle(unsigned Seed,long long End);
    bool Sample(unsigned Seed,long long End,double X,double Y,unsigned Surface,double& Value);
};

// Same independent ASCII draw keys as the prototype. No advancing stream.
double FarmDraw(unsigned Seed,const char* Channel,unsigned Index,const char* Detail=nullptr,int Day=0);
}
