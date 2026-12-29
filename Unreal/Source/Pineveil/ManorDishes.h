#pragma once
#include "ManorRooms.h"
#include "ManorContact.h"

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

// Archive order is append-only. The plan occupies a free bay of the actual
// utility shelf, outside the bowl stacks. Measurements are in UE centimetres.
namespace Storage
{
inline constexpr int Plan=Crockery::Count, Plate=Plan+1, Chopsticks=Plate+1;
inline constexpr int Broom=Chopsticks+1, Mop=Broom+1, Count=Mop+1;
inline bool Tool(int I) { return I==Broom || I==Mop; }
inline constexpr float SideShelfZ=39.4f;
inline constexpr Point SettingStand{750,666};
inline constexpr Point TableAxis{.93597f,-.35208f};
inline bool Setting(int I) { return I==Plate || I==Chopsticks; }
inline GripSpec Grip(int I)
{
    if (Tool(I)) return WoodenShaft;
    if (I==Plan) return PaperEdge;
    return I==Chopsticks ? WoodPair : ChinaRim;
}
inline float Radius(int I) { return Setting(I) ? 12.f : 9.f; }
inline Point Dining(int I,const Fittings& Parts=Original)
{
    const auto Local=Setting(I) ? Point{4.8f,7.19793f}+TableAxis*(I==Plate ? 32.f : 58.f)+
        Point{-TableAxis.Y,TableAxis.X}*10 : Crockery::TableSpot-Original.Dining.Origin;
    return Parts.Dining.At(Local);
}
inline constexpr Point Along{.93501513f,-.35460782f};
inline Point Bay(float Depth,float Offset=256)
{
    const Point Origin{35.11485f,1374.53431f}, Face{-Along.Y,Along.X};
    return Origin+Along*Offset+Face*Depth;
}
inline Frame2 RackFrame(const Fittings& Parts)
{
    return Parts.Store.Child(Bay(225,201),Along);
}
inline Point Rack() { return RackFrame(Original).Origin; }
inline float Hook(int I) { return I==Broom ? 179.68f : 222.32f; }
inline float Length(int I) { return I==Broom ? 142.45f : 135.71f; }
inline Point End(int I) { return Tool(I)?Along*(Length(I)*.5f):Point{}; }
// A cup uses the ordinary dish footprint. Apply the same handle clearance
// whichever object was set down first, including when reading a slot.
inline bool Overlap(int I,int J,Point D)
{
    if (!Tool(I) && !Tool(J)) return D.Length()<Radius(I)+Radius(J);
    const float X=D.X*Along.X+D.Y*Along.Y, Y=D.X*Along.Y-D.Y*Along.X;
    const float Width=End(I).Length()+End(J).Length();
    return Point{Max(0,Max(X,-X)-Width),Y}.Length()<32;
}
inline constexpr float Suspended=6;
inline Point Shelf(int I,const Fittings& Parts=Original)
{
    if (Tool(I)) return RackFrame(Parts).At({Hook(I)-201,-6});
    if (Setting(I)) return Crockery::Back().At(I==Plate ? 48 : 88,27);
    return I==Plan ? Parts.Store.At(Bay(29)) : Crockery::Shelf(I);
}
inline Point Stand(int I,const Fittings& Parts=Original)
{
    if (Tool(I)) return RackFrame(Parts).At({Hook(I)-201,-49});
    if (Setting(I)) return Crockery::Stand(I==Plate ? 1 : 2);
    return I==Plan ? Parts.Store.At(Bay(72)) : Crockery::Stand(I);
}
inline constexpr float PlanZ=72;
// Park the single Dusk storage chest along the closed end of the bay.
inline constexpr Point CrateShift{-120,95};
}

enum class BowlPlace { Shelf, Held, Table, Floor, Resident };
struct ShelfItem
{
    BowlPlace Place=BowlPlace::Shelf;
    Point Feet{};
};

struct DishRack
{
    ShelfItem Items[Storage::Count];
    // A bound, loose scene instance has its own support. It is not an
    // element of the Dusk stack and has no fixed position at the table.
    static constexpr bool Portable(int I)
    {
        return I>=0 && (I<Crockery::Count || I==Storage::Plate || I==Storage::Chopsticks);
    }
    bool Transfer(int I,bool PickUp,bool Home,bool Contact,bool Supported)
    {
        if (!Portable(I) || !Contact || !Supported) return false;
        auto& Item=Items[I];
        if (PickUp)
        {
            if (Held()>=0 || Item.Place!=(Home?BowlPlace::Shelf:BowlPlace::Table)) return false;
            Item.Place=BowlPlace::Held;
        }
        else
        {
            if (Held()!=I) return false;
            Item.Place=Home?BowlPlace::Shelf:BowlPlace::Table;
        }
        return true;
    }
    int Loan() const
    {
        for (int I=Storage::Broom; I<Storage::Count; ++I)
            if (Items[I].Place==BowlPlace::Resident) return I;
        return -1;
    }
    int Held() const
    {
        for (int I=0; I<Storage::Count; ++I)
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
    bool Empty(BowlPlace Place,Point At,int Candidate=-1) const
    {
        for (int I=0; I<Storage::Count; ++I)
        {
            if (Items[I].Place!=Place) continue;
            if (Storage::Overlap(I,Candidate,Items[I].Feet-At)) return false;
        }
        return true;
    }
    Point At(int I,const Fittings& Parts=Original) const
    {
        if (Items[I].Place==BowlPlace::Table) return Storage::Dining(I,Parts);
        return Items[I].Place==BowlPlace::Shelf ? Storage::Shelf(I,Parts) : Items[I].Feet;
    }
    float BaseHeight(int I) const
    {
        const auto& B=Items[I];
        if (B.Place==BowlPlace::Table) return TableHeight;
        if (B.Place==BowlPlace::Floor) return Height(B.Feet);
        return ShelfHeight(I);
    }
    float ShelfHeight(int I) const
    {
        if (I==Storage::Plan) return Storage::PlanZ;
        if (Storage::Tool(I)) return Storage::Suspended;
        if (Storage::Setting(I)) return Storage::SideShelfZ;
        int Level=0;
        for (int J=I%Crockery::Stacks; J<I; J+=Crockery::Stacks)
            if (Items[J].Place==BowlPlace::Shelf) ++Level;
        return Crockery::Surface(I)+Level*3.2f;
    }
    static constexpr int Fields=Storage::Count*3;
    void Write(float* Data) const;
    bool Read(const float* Data,const Survey& Scene,int Records);
};
}
