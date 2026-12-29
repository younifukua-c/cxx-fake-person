#pragma once
#include "ManorWeather.h"

// Called from the existing ecology rule executable after EXPECT and Close.
static int GroundChecks()
{
    constexpr long long Start=5*1440+510;
    GroundCell Soil{-100,0,100,1,1,1,Start,0};
    GroundCell UnderRoof{0,0,100,1,0,1,Start,0};
    GroundCell UnderLeaves{100,0,100,1,.35,1,Start,0};
    GroundCell Fast{100,0,100,2,.35,2,Start,0};
    double Film=-1;
    EXPECT(!Soil.Sample(Seed,Start+5,0,0,1,Film));
    EXPECT(!Soil.Sample(Seed,Start+5,-1,0,2,Film));
    EXPECT(Soil.Through==Start && Film==-1);
    EXPECT(Soil.Sample(Seed,Start+20,-1,0,1,Film));
    EXPECT(Film>0 && UnderLeaves.Through==Start && UnderRoof.Through==Start);
    EXPECT(UnderRoof.Sample(Seed,Start+20,0,0,1,Film) && Film==0);
    EXPECT(UnderLeaves.Sample(Seed,Start+20,101,1,1,Film) && Film>0 && Film<Soil.Wetness);
    EXPECT(Fast.Sample(Seed,Start+20,101,1,2,Film) && Film<UnderLeaves.Wetness);
    // A roof added after the shower cannot remove the water already there.
    const double Wet=Soil.Wetness;
    Soil.Throughfall=0;
    GroundCell Split=Soil;
    EXPECT(Soil.Settle(Seed,Start+40) && Soil.Wetness>0 && Soil.Wetness<Wet);
    EXPECT(Split.Settle(Seed,Start+27) && Split.Settle(Seed,Start+40));
    EXPECT(Soil.Wetness==Split.Wetness && !Split.Settle(Seed,Start+39));
    EXPECT(Split.Settle(Seed,Start+40) && Soil.Wetness==Split.Wetness);
    EXPECT(!Split.Settle(Seed,Start+40+1441) && Soil.Wetness==Split.Wetness);
    // Compare the default material against the open ground in a real session.
    Session Clock;
    Clock.Day=6;
    Clock.Minute=1435;
    Ecology Yard(Clock,Seed);
    GroundCell Control{0,0,100,1,1,1,Yard.Through,Yard.SurfaceWetness};
    Clock.SetMinute(1445);
    EXPECT(Yard.AdvanceTo(Clock,Seed) && Yard.SurfaceAt(Control,Seed,20,50,1,Film));
    EXPECT(Clock.Day==7 && Close(Yard.SurfaceWetness,Film));
    return 0;
}
