#pragma once
#include "ManorRooms.h"

namespace Manor
{
// Stable IDs, one record per bowl. The visible stack is derived from these
// records, never a second inventory or a count cached by the controller.
namespace Crockery
{
inline constexpr int Count=31, Columns=4, Stacks=8;
inline constexpr Point TableSpot{620,655};
inline const Wall& Back() { return Rooms::Runs[Rooms::Second]; }
inline Point Base() { return Back().At(68,26); }
inline Point Shelf(int I) { return Back().At(68+((I%Columns)-1.5f)*21,27); }
inline Point Stand(int I) { return Back().At(68+((I%Columns)-1.5f)*21,71); }
inline float Surface(int I) { return (I%Stacks)<Columns ? 72.f : 104.6f; }
}

enum class BowlPlace { Shelf, Held, Table, Floor };
struct Bowl
{
    BowlPlace Place=BowlPlace::Shelf;
    Point Feet{};
};

struct DishRack
{
    Bowl Items[Crockery::Count];
    int Held() const
    {
        for (int I=0; I<Crockery::Count; ++I)
            if (Items[I].Place==BowlPlace::Held) return I;
        return -1;
    }
    bool Top(int I) const
    {
        if (Items[I].Place==BowlPlace::Shelf)
            for (int J=I+Crockery::Stacks; J<Crockery::Count; J+=Crockery::Stacks)
                if (Items[J].Place==BowlPlace::Shelf) return false;
        return true;
    }
    bool Empty(BowlPlace Place,Point At) const
    {
        for (const auto& B : Items)
            if (B.Place==Place && Distance(B.Feet,At)<18) return false;
        return true;
    }
    Point At(int I) const
    {
        return Items[I].Place==BowlPlace::Shelf ? Crockery::Shelf(I) : Items[I].Feet;
    }
    float BaseHeight(int I) const
    {
        const auto& B=Items[I];
        if (B.Place==BowlPlace::Table) return TableHeight;
        if (B.Place==BowlPlace::Floor) return Height(B.Feet);
        int Level=0;
        for (int J=I%Crockery::Stacks; J<I; J+=Crockery::Stacks)
            if (Items[J].Place==BowlPlace::Shelf) ++Level;
        return Crockery::Surface(I)+Level*3.2f;
    }
    static constexpr int Fields=Crockery::Count*3;
    void Write(float* Data) const;
    bool Read(const float* Data,const Survey& Scene);
};
}
