#pragma once
#include "ManorEcology.h"

namespace Manor
{
struct PenStock;
// Value contract for the optional outdoor section of the owner's checkpoint.
// Pass individual numbers through the archive. Never dump the object layout.
struct EcologySave
{
    static constexpr int Version=2;
    enum Field : int
    {
        Schema, Seed, Through, Surface, Tank, Tub, Grain, Valve, Cut, Egg, Charges,
        TomatoWater, TomatoGrowth, TomatoChill, GreensWater, GreensGrowth, GreensChill,
        Generation, Age, Hunger, Thirst, Health, Illness, Cold, Heat, Damage,
        Meal, Death, Cleared, Cause, NestDay, Layer, Phase, Fields
    };
    static constexpr int LegacyFields=NestDay;
    static constexpr int HenFields=Cause-Generation+1;
    static bool ReadHen(const double* V,int Count,unsigned SavedSeed,int Day,int Limit,Hen& Out);
    static bool WriteHen(double* V,int Count,unsigned SavedSeed,int Day,int Limit,const Hen& H);
    // The v3 balance is replaced, never added to the current pen. A v4
    // record with just the bowl is explicitly empty, even after transfer.
    static bool ReadReserve(const double* V,int Count,bool Legacy,int Balance,
        unsigned SavedSeed,int Day,PenStock& Out);
    // Doubles preserve the full seed, minute cursor, fractional rations and
    // near-threshold plant and animal values after repeated save/load cycles.
    static bool Store(double* Out,int Count,const Session& Clock,unsigned WorldSeed,const Ecology& Yard);
    static bool Restore(const double* Data,int Count,const Session& Clock,unsigned& WorldSeed,Ecology& Yard);
};
}
