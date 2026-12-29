#pragma once
#include "ManorEcology.h"
#include "ManorSession.h"

namespace Manor
{
// A lot is ONE physical seed and its possible outlets. An actor ID, not
// the order of picking or an array of loose inventory counts, owns it.
struct PlantLot
{
    Plant Kind=Plant::Tomato;
    int Bed=-1, Picked=0;
    int Slots() const { return Kind==Plant::Tomato ? 3 : 1; }
    int Rank(int Slot) const { return Kind==Plant::Greens || Slot==2 ? Slot : 1-Slot; }
    bool Live() const { return Bed>=0 && Picked<Slots(); }
    bool ValidSlot(int Slot) const { return Slot>=0 && Slot<Slots(); }
};

struct CropBed
{
    OutdoorBed Root;
    double Exposure=1;
    int FullDose=0; // ml from the physical bed specification
    bool Covered=false;
};

struct WateringCan
{
    int Capacity=0, Water=0; // ml, never the number of HUD clicks
    int Draw(const Ecology& Source,const Session& S,const GripSpec& Empty) const;
};

enum class FieldUse { None, Lift, Return, Sow, Cover, Pick, Fill, Pour };
struct FieldTarget
{
    FieldUse Use=FieldUse::None;
    FieldItem Item;
    int Bed=-1;
    GripSpec Tare{}; // fill only, sampled from the bound tool, never a save field
};

struct Cultivation
{
    // Upper bounds only. A new empty state has no seeds, water or harvest.
    static constexpr int MaxBeds=12, MaxLots=48, MaxCans=4;
    int Beds=0, Lots=0, Cans=0;
    CropBed Plots[MaxBeds]{};
    PlantLot Seeds[MaxLots]{};
    WateringCan Tools[MaxCans]{};

    int Living(int Bed) const;
    void Grow(const OutdoorAir& Weather);
    bool OnTray(FieldItem Item) const;
    bool Can(const FieldTarget& Target,const Session& S,const Ecology& Yard) const;
    bool Finish(const FieldTarget& Target,Session& S,Ecology& Yard);
    bool Valid(FieldItem Held) const;
    int Fields() const { return 3+4*Beds+2*Lots+Cans; }
    bool Write(double* Out,int Count,FieldItem Held) const;
    bool Read(const double* Values,int Count,FieldItem& Held);
};

// The controller owns the physical contact. A change in hand, day, owner
// or visibility aborts the intent before any inventory transition.
struct FieldWork
{
    FieldTarget Target;
    FieldItem Before;
    int Day=0;
    double Started=0;
    void Cancel() { Target={}; }
    bool Due(const Session& S) const;
    bool Begin(FieldTarget What,const Session& S,const Ecology& Yard,const Cultivation& Stock,bool Contact);
    bool Continue(Session& S,Ecology& Yard,Cultivation& Stock,bool Contact);
};
}
