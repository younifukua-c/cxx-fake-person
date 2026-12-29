#pragma once
#include "ManorPen.h"

// Part of the ordinary ecology rule executable. Real visibility, input,
// support, map bindings and engine archive I/O need separate scene tests.
extern "C" int PenChecks()
{
    constexpr unsigned Key=19;
    Session S;
    S.Playing=true;
    Ecology Y(S,Key);
    PenStock Box;
    EXPECT(EcologySave::ReadReserve(nullptr,0,true,0,Key,S.Day,Box));
    EXPECT(!Box.Occupied() && !Box.Reserve.Alive());
    Box.Bowl=.5;
    EXPECT(!Box.Fits(1,1,0));
    EXPECT(EcologySave::ReadReserve(nullptr,0,true,1,Key,S.Day,Box));
    EXPECT(EcologySave::ReadReserve(nullptr,0,true,1,Key,S.Day,Box));
    EXPECT(!EcologySave::ReadReserve(nullptr,0,true,2,Key,S.Day,Box));
    EXPECT(Box.Occupied() && Box.Reserve.Generation==2 && Box.Bowl==0);
    const int Arrival=Box.Reserve.AgeDays;
    PenWork Job;
    auto Start=[&](PenUse Use,bool Here=true)
    {
        return Job.Begin(Use,S,Y,Key,Box,1,Here);
    };
    auto Hold=[&](double Minutes,bool Here=true)
    {
        S.SetMinute(S.Minute+Minutes);
        return Y.AdvanceTo(S,Key,Box.Occupied()?&Box.Reserve:nullptr,Box.Occupied()?&Box.Bowl:nullptr) && Job.Continue(S,Y,Key,Box,1,Here);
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
    Y.Trough=0; // Dry before feeding, not after an egg has already been laid.
    EXPECT(Y.AdvanceTo(S,Key,Box.Occupied()?&Box.Reserve:nullptr,Box.Occupied()?&Box.Bowl:nullptr) && Start(PenUse::Scatter) && Hold(1.5));
    EXPECT(Y.Grain==3 && Y.Bird.LastMeal==1 && !Start(PenUse::Scatter));
    EXPECT(Box.Reserve.LastMeal==0 && Box.Reserve.Hunger==32 && Box.Bowl==0);
    EXPECT(!Y.EggAvailable(Key) && !Start(PenUse::Collect) && !Y.EggTaken);
    using Save=EcologySave;
    double Archive[Save::Fields];
    unsigned ReadKey=0;
    EXPECT(Save::Store(Archive,Save::Fields,S,Key,Y));
    EXPECT(Save::Restore(Archive,Save::Fields,S,ReadKey,Y) && ReadKey==Key && !Y.EggAvailable(Key));
    // Yesterday's feed cannot turn into an egg after water returns tomorrow.
    Session Tomorrow=S;
    Ecology Dry=Y;
    EXPECT(Dry.Nest.Phase==EggPhase::Pending && Tomorrow.SetMinute(1440));
    EXPECT(Dry.AdvanceTo(Tomorrow,Key) && Dry.Nest.Phase==EggPhase::Empty);
    EXPECT(Dry.SetValve(true));
    Tomorrow.SetMinute(1);
    EXPECT(Dry.AdvanceTo(Tomorrow,Key) && Dry.Trough>0 && !Dry.EggAvailable(Key));
    EXPECT(Start(PenUse::Open) && Hold(.5) && Y.Valve);
    EXPECT(Start(PenUse::Shut) && Hold(1) && !Y.Valve && Y.Trough>0);
    EXPECT(Save::Store(Archive,Save::Fields,S,Key,Y));
    Ecology Old(S,0);
    EXPECT(!Save::Restore(Archive,Save::LegacyFields,S,ReadKey,Old));
    Archive[Save::Schema]=1;
    EXPECT(!Save::Restore(Archive,Save::Fields,S,ReadKey,Old));
    EXPECT(Save::Restore(Archive,Save::LegacyFields,S,ReadKey,Old) && !Old.EggAvailable(Key));
    EXPECT(!Old.Scatter(Key) && !Old.TakeEgg(Key));
    EXPECT(Start(PenUse::Collect));
    EXPECT(!Hold(1,false) && Box.Eggs==0 && !Y.EggTaken);
    EXPECT(!Job.Begin(PenUse::Collect,S,Y,Key,Box,0,true));
    EXPECT(Start(PenUse::Collect) && Hold(1) && Box.Eggs==1 && Y.EggTaken==1);
    EXPECT(!Hold(2) && !Start(PenUse::Collect) && !Y.EggAvailable(Key));
    EXPECT(Y.Grain==3 && Y.EggTaken==1 && Box.Eggs==1);
    EXPECT(!Box.Fits(0,1,1) && !Box.Fits(1,2,1) && !Box.Fits(1,1,0));
    EXPECT(Box.Fits(1,1,1) && !Start(PenUse::Transfer));
    S.Minute=1439.75;
    EXPECT(Y.AdvanceTo(S,Key,Box.Occupied()?&Box.Reserve:nullptr,Box.Occupied()?&Box.Bowl:nullptr) && Start(PenUse::Open));
    EXPECT(!Hold(.5) && !Y.Valve && S.Day==2);
    EXPECT(Start(PenUse::Scatter) && Hold(1.5));
    EXPECT(Y.EggAvailable(Key));
    EXPECT(!Start(PenUse::Collect) && Y.EggTaken==1 && Box.Eggs==1);
    EXPECT(Box.Reserve.AgeDays==Arrival+1 && Box.Reserve.Thirst>0 && !Box.Reserve.LastMeal);
    const double Primary=Y.Bird.Hunger, Grain=Y.Grain;
    EXPECT(Start(PenUse::TendReserve) && !Hold(1) && !Hold(1,false));
    EXPECT(Box.Reserve.LastMeal==0 && Y.Grain==Grain);
    Ecology Baseline=Y;
    EXPECT(Start(PenUse::TendReserve) && Hold(2));
    EXPECT(Baseline.AdvanceTo(S,Key) && Y.Cistern==Baseline.Cistern-1);
    EXPECT(Box.Reserve.LastMeal==S.Day && Box.Reserve.Thirst==0 && Y.Grain==Grain-1);
    EXPECT(Y.Bird.Hunger==Primary && Box.Bowl<1);
    double Data[EcologySave::HenFields];
    EXPECT(EcologySave::WriteHen(Data,EcologySave::HenFields,Key,S.Day,2,Box.Reserve));
    Hen Restored{};
    EXPECT(EcologySave::ReadHen(Data,EcologySave::HenFields,Key,S.Day,2,Restored));
    EXPECT(Restored.Generation==2 && Restored.LastMeal==S.Day && Restored.AgeDays==Arrival+1);
    Data[EcologySave::Health-EcologySave::Generation]=-1;
    EXPECT(!EcologySave::ReadHen(Data,EcologySave::HenFields,Key,S.Day,2,Restored));
    EXPECT(Restored.Generation==2 && Restored.Health==Box.Reserve.Health);
    // Losing the second hen and clearing its slot must not issue a replacement.
    PenStock Closed=Box;
    Closed.Reserve.Health=0;
    Closed.Reserve.Cause=HenLoss::Deprivation;
    Closed.Reserve.Died=S.Day;
    EXPECT(Job.Begin(PenUse::ClearReserve,S,Y,Key,Closed,1,true));
    EXPECT(!Job.Continue(S,Y,Key,Closed,1,false));
    EXPECT(!Closed.Reserve.Cleared);
    EXPECT(Job.Begin(PenUse::ClearReserve,S,Y,Key,Closed,1,true));
    Session Later=S;
    Later.SetMinute(S.Minute+3);
    Ecology Pens=Y;
    EXPECT(Pens.AdvanceTo(Later,Key,&Closed.Reserve,&Closed.Bowl));
    EXPECT(Job.Continue(Later,Pens,Key,Closed,1,true));
    double State[1+EcologySave::HenFields]={Closed.Bowl};
    EXPECT(EcologySave::WriteHen(State+1,EcologySave::HenFields,Key,S.Day,2,Closed.Reserve));
    PenStock Saved;
    EXPECT(EcologySave::ReadReserve(State,1+EcologySave::HenFields,false,0,Key,S.Day,Saved));
    EXPECT(!Saved.Occupied() && Saved.Reserve.Cleared==S.Day && Saved.Fits(1,1,1));
    State[1+EcologySave::Age-EcologySave::Generation]+=1;
    EXPECT(!EcologySave::ReadReserve(State,1+EcologySave::HenFields,false,0,Key,S.Day+10,Saved));
    EXPECT(Saved.Reserve.AgeDays==Arrival+1 && Saved.Reserve.Cleared==S.Day);
    Y.Bird.Health=0;
    Y.Bird.Died=S.Day;
    Y.Bird.Cause=HenLoss::Deprivation;
    EXPECT(!Start(PenUse::Transfer) && Start(PenUse::Clear) && Hold(3));
    const PenStock Legacy;
    EXPECT(!Job.Begin(PenUse::Transfer,S,Y,Key,Legacy,1,true));
    EXPECT(Start(PenUse::Transfer) && !Hold(1));
    Job.Cancel();
    EXPECT(!Hold(2) && Box.Occupied() && Y.Bird.Generation==1);
    PenStock Lost=Box;
    Lost.Reserve.AgeDays=Lost.Reserve.LifespanDays-1;
    Lost.Reserve.Round(Outdoors(Key,S.Day).At(1320),S.Day,true,Lost.Bowl);
    EXPECT(!Lost.Reserve.Alive() && Lost.Reserve.Cause==HenLoss::Age && !Lost.Transfer(Y));
    EXPECT(Box.Occupied() && Box.Reserve.Alive() && Y.Bird.Generation==1);
    EXPECT(Start(PenUse::Transfer) && Hold(2));
    EXPECT(!Box.Occupied() && Y.Bird.Generation==2 && !Start(PenUse::Transfer));
    EXPECT(Y.Bird.LastMeal==Restored.LastMeal && Y.Bird.AgeDays==Restored.AgeDays);
    EXPECT(Y.Bird.Health==Restored.Health && Y.Bird.Hunger==Restored.Hunger && Y.EggTaken==1);
    EXPECT(Box.Fits(1,Y.Bird.Generation,Y.EggTaken));
    EXPECT(!EcologySave::ReadReserve(&Box.Bowl,1,false,1,Key,S.Day,Saved));
    EXPECT(!EcologySave::ReadReserve(&Box.Bowl,1,true,1,Key,S.Day,Saved));
    EXPECT(EcologySave::ReadReserve(&Box.Bowl,1,false,0,Key,S.Day,Saved));
    EXPECT(EcologySave::ReadReserve(&Box.Bowl,1,false,0,Key,S.Day,Saved));
    EXPECT(!Saved.Occupied() && Saved.Bowl==Box.Bowl && Saved.Fits(1,2,1) && !Saved.Transfer(Y));
    // The day-two egg was laid by the previous occupant. The single
    // rack place is full. Neither a dry night nor feeding its successor
    // can replace it. Restore into a new yard before attempting collection.
    Y.Trough=0;
    EXPECT(Y.EggAvailable(Key) && S.SetMinute(S.Minute+1440) && Y.AdvanceTo(S,Key));
    EXPECT(Start(PenUse::Scatter) && Hold(1.5) && !Start(PenUse::Collect));
    EXPECT(EcologySave::Store(Archive,Save::Fields,S,Key,Y));
    Ecology Loaded(S,0);
    EXPECT(Save::Restore(Archive,Save::Fields,S,ReadKey,Loaded) && ReadKey==Key);
    EXPECT(Loaded.Trough==0 && Loaded.Bird.Generation==2 && Loaded.EggAvailable(Key));
    EXPECT(Loaded.Nest.Day==2 && Loaded.Nest.Layer==1 && Box.Eggs==1);
    Archive[Save::Egg]=2; // A receipt for that day contradicts a still occupied nest.
    EXPECT(!Save::Restore(Archive,Save::Fields,S,ReadKey,Loaded));
    EXPECT(Loaded.EggTaken==1 && Loaded.EggAvailable(Key));
    Ecology Broken=Loaded;
    EXPECT(!Broken.LoseEgg(2,2) && Broken.LoseEgg(2,1) && !Broken.LoseEgg(2,1));
    EXPECT(Save::Store(Archive,Save::Fields,S,Key,Broken));
    EXPECT(Save::Restore(Archive,Save::Fields,S,ReadKey,Broken) && !Broken.TakeEgg(Key) && Broken.EggTaken==1);
    // Same inventory, now with a second free rack socket in the fixture.
    EXPECT(Job.Begin(PenUse::Collect,S,Loaded,Key,Box,2,true));
    S.SetMinute(S.Minute+1);
    EXPECT(Loaded.AdvanceTo(S,Key) && Job.Continue(S,Loaded,Key,Box,2,true));
    EXPECT(Save::Store(Archive,Save::Fields,S,Key,Loaded));
    EXPECT(Save::Restore(Archive,Save::Fields,S,ReadKey,Y));
    EXPECT(!Job.Begin(PenUse::Collect,S,Y,Key,Box,2,true) && !Y.TakeEgg(Key));
    EXPECT(Y.EggTaken==S.Day && Box.Eggs==2 && !Y.EggAvailable(Key));
    return 0;
}
