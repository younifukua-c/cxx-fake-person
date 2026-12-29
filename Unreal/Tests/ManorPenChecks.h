#pragma once
#include "ManorPen.h"

// Part of the ordinary ecology rule executable. Real visibility, input,
// support, map bindings and engine archive I/O need separate scene tests.
static int PenChecks()
{
    constexpr unsigned Key=19;
    Session S;
    S.Playing=true;
    Ecology Y(S,Key);
    PenStock Box{0,1};
    PenWork Job;
    auto Start=[&](PenUse Use,bool Here=true)
    {
        return Job.Begin(Use,S,Y,Key,Box,1,Here);
    };
    auto Hold=[&](double Minutes,bool Here=true)
    {
        S.SetMinute(S.Minute+Minutes);
        return Y.AdvanceTo(S,Key) && Job.Continue(S,Y,Key,Box,1,Here);
    };
    EXPECT(!Start(PenUse::Scatter,false));
    S.Location=Place::Hand;
    EXPECT(!Start(PenUse::Scatter));
    S.Location=Place::Tabletop;
    EXPECT(Start(PenUse::Scatter) && !Hold(.5));
    EXPECT(!Hold(1,false) && !Hold(2) && Y.Grain==4 && !Y.Bird.LastMeal);
    EXPECT(Start(PenUse::Scatter));
    S.Player.Moving=true;
    EXPECT(!Hold(2) && Y.Grain==4);
    S.Player.Moving=false;
    EXPECT(Start(PenUse::Scatter));
    S.Minute+=2;
    EXPECT(!Job.Continue(S,Y,Key,Box,1,true) && Y.Grain==4);
    EXPECT(Y.AdvanceTo(S,Key) && Start(PenUse::Scatter) && Hold(1.5));
    EXPECT(Y.Grain==3 && Y.Bird.LastMeal==1 && !Start(PenUse::Scatter));
    Y.Trough=0;
    EXPECT(!Y.EggAvailable(Key) && !Start(PenUse::Collect) && !Y.EggTaken);
    EXPECT(Start(PenUse::Open) && Hold(.5) && Y.Valve);
    EXPECT(Start(PenUse::Shut) && Hold(1) && !Y.Valve && Y.Trough>0);
    EXPECT(Start(PenUse::Collect));
    EXPECT(!Hold(1,false) && Box.Eggs==0 && !Y.EggTaken);
    EXPECT(!Job.Begin(PenUse::Collect,S,Y,Key,Box,0,true));
    EXPECT(Start(PenUse::Collect) && Hold(1) && Box.Eggs==1 && Y.EggTaken==1);
    EXPECT(!Hold(2) && !Start(PenUse::Collect) && !Y.EggAvailable(Key));
    EXPECT(Y.Grain==3 && Y.EggTaken==1 && Box.Eggs==1);
    EXPECT(!Box.Fits(0,1,1) && !Box.Fits(1,2,1) && !Box.Fits(1,1,0));
    EXPECT(Box.Fits(1,1,1) && !Start(PenUse::Transfer));
    S.Minute=1439.75;
    EXPECT(Y.AdvanceTo(S,Key) && Start(PenUse::Open));
    EXPECT(!Hold(.5) && !Y.Valve && S.Day==2);
    EXPECT(Start(PenUse::Scatter) && Hold(1.5));
    EXPECT(Y.EggAvailable(Key));
    EXPECT(!Start(PenUse::Collect) && Y.EggTaken==1 && Box.Eggs==1);
    Y.Bird.Health=0;
    Y.Bird.Died=S.Day;
    Y.Bird.Cause=HenLoss::Deprivation;
    EXPECT(!Start(PenUse::Transfer) && Start(PenUse::Clear) && Hold(3));
    const PenStock Legacy;
    EXPECT(!Job.Begin(PenUse::Transfer,S,Y,Key,Legacy,1,true));
    EXPECT(Start(PenUse::Transfer) && !Hold(1));
    Job.Cancel();
    EXPECT(!Hold(2) && Box.Reserve==1 && Y.Bird.Generation==1);
    EXPECT(Start(PenUse::Transfer) && Hold(2));
    EXPECT(!Box.Reserve && Y.Bird.Generation==2 && !Start(PenUse::Transfer));
    EXPECT(Box.Fits(1,Y.Bird.Generation,Y.EggTaken));
    double Archive[EcologySave::Fields];
    EXPECT(EcologySave::Store(Archive,EcologySave::Fields,S,Key,Y));
    return 0;
}
