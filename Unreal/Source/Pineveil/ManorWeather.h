#pragma once

namespace Manor
{
enum class Quarter { Winter, Spring, Summer, Autumn };
enum class Front { Normal, Leak, Frost, Flood };
struct OutdoorAir
{
    double Degrees, Humidity, Rain;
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

// Same independent ASCII draw keys as the prototype. No advancing stream.
double FarmDraw(unsigned Seed,const char* Channel,unsigned Index,const char* Detail=nullptr,int Day=0);
}
