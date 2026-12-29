#pragma once
#include "ManorEcology.h"

namespace Manor
{
// Value contract for the optional outdoor section of the owner's checkpoint.
// Pass individual numbers through the archive. Never dump the object layout.
struct EcologySave
{
    static constexpr int Version=1;
    enum Field : int
    {
        Schema, Seed, Through, Surface, Tank, Tub, Grain, Valve, Cut, Egg, Charges,
        TomatoWater, TomatoGrowth, TomatoChill, GreensWater, GreensGrowth, GreensChill,
        Generation, Age, Hunger, Thirst, Health, Illness, Cold, Heat, Damage,
        Meal, Death, Cleared, Cause, Fields
    };
    // Doubles preserve the full seed, minute cursor, fractional rations and
    // near-threshold plant and animal values after repeated save/load cycles.
    static bool Store(double* Out,int Count,const Session& Clock,unsigned WorldSeed,const Ecology& Yard);
    static bool Restore(const double* Data,int Count,const Session& Clock,unsigned& WorldSeed,Ecology& Yard);
};
}
