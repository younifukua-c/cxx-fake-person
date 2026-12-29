#pragma once
#include "ManorWeather.h"

namespace Manor
{
class Session;
struct Cultivation;
enum class Plant { Tomato, Greens };
struct OutdoorBed
{
    // One planted, weeded bed at normal density. No passive watering.
    double Moisture=0, Growth=0, Chill=0;
    void Soak(const OutdoorAir& Air);
    void Grow(Plant Seed,const OutdoorAir& Air);
};

enum class HenLoss { None, Deprivation, Age };
struct Hen
{
    int Generation, AgeDays, LifespanDays, LastLayDays;
    double Hunger=32, Thirst=0, Health=100, Illness=0;
    double Cold=0, Heat=0, Damage=0;
    int LastMeal=0, Died=0, Cleared=0;
    HenLoss Cause=HenLoss::None;
    bool Alive() const { return Generation>0 && Health>0; }
    static Hen Arrive(unsigned Seed,int Generation);
    bool Feed(int Day,double& Grain);
    void Drink(double& Litres);
    void Round(const OutdoorAir& Air,int Day,bool Overnight,double& Litres);
    bool Lays(unsigned Seed,int Day,Quarter Season) const;
};

// Single nest on the installed pen. Only Laid occupies the socket.
// Pending is a completed feed awaiting water, never a collectible egg.
enum class EggPhase { Empty, Pending, Laid, Taken, Lost };
struct NestSlot
{
    int Day=0, Layer=0;
    EggPhase Phase=EggPhase::Empty;
};

// One hen's share of the barn, one covered cistern and two outdoor beds.
// Caller owns the Session clock, seed and household stores. Only completed
// work and transfers enter here. Advancing the camera never calls these.
struct Ecology
{
    static constexpr double CisternCapacity=112, TroughCapacity=38, GrainCapacity=124;
    OutdoorBed Tomatoes, Greens;
    Hen Bird;
    NestSlot Nest;
    double SurfaceWetness=0, Cistern=42, Trough=15, Grain=4;
    bool Valve=false;
    int Harvested=0, EggTaken=0, CanCharges=0;
    // Last settled whole minute, for skipping time and idempotent resume.
    long long Through;
    Ecology(const Session& Clock,unsigned Seed);
    bool AdvanceTo(const Session& Clock,unsigned Seed,Hen* Other=nullptr,double* Bowl=nullptr,
        Cultivation* Garden=nullptr);
    bool SetValve(bool Open);
    bool Scatter(unsigned Seed);
    bool EggAvailable(unsigned Seed) const;
    bool TakeEgg(unsigned Seed);
    bool LoseEgg(int Day,int Layer);
    bool Clear();
    bool Replace(unsigned Seed,int& StockHens);
    bool HarvestMargin(unsigned Seed,double CompletedFood);
    bool Irrigate(Plant Crop,int& Water);
    static bool Irrigate(OutdoorBed& Plot,int& Millilitres,int FullDose);
    // The same settled cursor for contact, terrain responses and inspection.
    bool SurfaceAt(GroundCell& Cell,unsigned Seed,double X,double Y,unsigned Material,double& Wet) const
    {
        return Cell.Sample(Seed,Through,X,Y,Material,Wet);
    }
private:
    int Today() const { return int(Through/1440)+1; }
    void ResolveLay(unsigned Seed,Quarter Season);
    void RainAndDrain(const OutdoorAir& Air);
};
}
