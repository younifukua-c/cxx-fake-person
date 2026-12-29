#pragma once
#include "ManorCrops.h"

// Synthetic small inventory to exercise the native transaction boundary.
// No measured world grip, actual litres or plants are supplied by this test.
static int CropChecks()
{
    using K=FieldItem::Kind;
    using A=FieldUse;
    constexpr unsigned Key=19;
    Session S;
    S.Playing=true;
    Ecology Yard(S,Key);
    FieldWork Work;
    Cultivation Patch;
    Patch.Beds=2;
    Patch.Plots[0].FullDose=Patch.Plots[1].FullDose=500;
    Patch.Plots[1].Exposure=0;
    const FieldItem Seed0{K::Seed,0},Seed1{K::Seed,1},Can{K::Can,0};
    const FieldTarget Lift{A::Lift,Seed0},Sow{A::Sow,Seed0,0},Cover{A::Cover,Seed0,0};
    EXPECT(!Work.Begin(Lift,S,Yard,Patch,true) && !Patch.Can(Sow,S,Yard));
    Patch.Lots=2;
    Patch.Seeds[1].Kind=Plant::Greens;
    Patch.Cans=2;
    Patch.Tools[0].Capacity=700;
    Patch.Tools[1].Capacity=900;
    const auto Unused=Patch;
    auto Step=[&](double Minutes,bool Contact=true)
    {
        S.SetMinute(S.Minute+Minutes);
        return Yard.AdvanceTo(S,Key,nullptr,nullptr,&Patch) && Work.Continue(S,Yard,Patch,Contact);
    };
    auto Use=[&](FieldTarget T)
    {
        return Work.Begin(T,S,Yard,Patch,true) && Step(1);
    };
    EXPECT(!Work.Begin(Lift,S,Yard,Patch,false) && Use(Lift) && S.Holding());
    EXPECT(Work.Begin(Sow,S,Yard,Patch,true) && !Step(.5,false));
    EXPECT(Patch.Seeds[0].Bed<0 && S.FieldHand.Matches(Seed0));
    EXPECT(Use(Sow) && !S.Holding() && !Use(Lift) && Patch.Living(0)==0);
    EXPECT(Use(Cover) && !Use(Cover));
    EXPECT(Use({A::Lift,Seed1}) && !Use({A::Sow,Seed1,0}) && Use({A::Sow,Seed1,1}));
    EXPECT(Use({A::Cover,Seed1,1}) && Use({A::Lift,Can}));
    const GripSpec Empty{.35f,.4f,20,2,true};
    const FieldTarget Fill{A::Fill,Can,-1,Empty},Pour{A::Pour,Can,0};
    EXPECT(!Work.Begin({A::Fill,Can},S,Yard,Patch,true)); // unknown tare
    EXPECT(!Use(Pour) && Work.Begin(Fill,S,Yard,Patch,true));
    const double Before=Yard.Cistern;
    S.Player.Moving=true;
    EXPECT(!Work.Continue(S,Yard,Patch,true) && Before==Yard.Cistern && !Patch.Tools[0].Water);
    S.Player.Moving=false;
    Yard.Cistern=.25;
    EXPECT(Patch.Finish(Fill,S,Yard) && !Yard.Cistern && Patch.Tools[0].Water==250);
    Patch.Plots[0].Root.Moisture=0;
    const double Other=Patch.Plots[1].Root.Moisture;
    EXPECT(Patch.Finish(Pour,S,Yard) && !Patch.Tools[0].Water && !Patch.Tools[1].Water);
    EXPECT(Patch.Plots[0].Root.Moisture==50 && Patch.Plots[1].Root.Moisture==Other);
    Yard.Cistern=1.001;
    const WateringCan Large{1200,0};
    EXPECT(Large.Draw(Yard,S,Empty)==1001);
    // The same source and vessel, with existing water. Finish must use
    // the current carrier's capacity, not a quantity reserved on mouse-down.
    {
        auto Carry=S;
        auto WaterSource=Yard;
        auto Garden=Patch;
        WaterSource.Cistern=12;
        Garden.Tools[0]={12000,150};
        auto& Jar=Garden.Tools[0];
        const int Fresh=Jar.Draw(WaterSource,Carry,Empty);
        Carry.Home.Player.Fatigue=100;
        const int Tired=Jar.Draw(WaterSource,Carry,Empty);
        EXPECT(Tired>0 && Tired<Fresh && Fresh<Jar.Capacity-Jar.Water);
        const auto& Fit=Carry.PlayerFit;
        EXPECT(Fit.Test(Empty.Loaded(150+Tired),0,Carry.Day,100)==Access::Ready);
        EXPECT(Fit.Test(Empty.Loaded(151+Tired),0,Carry.Day,100)==Access::NoGrip);
        EXPECT(Garden.Finish(Fill,Carry,WaterSource));
        EXPECT(Jar.Water==150+Tired && WaterSource.Cistern==12-Tired/1000.);
        EXPECT(!Garden.Finish(Fill,Carry,WaterSource) && Jar.Water==150+Tired);
        EXPECT(!Garden.Tools[1].Water && Patch.Tools[0].Water==0 && Yard.Cistern==1.001);
        Carry.Home.Player.Fatigue=0;
        EXPECT(Garden.Finish(Fill,Carry,WaterSource) && Jar.Water>150+Tired);
    }
    OutdoorBed Damp{86,0,0};
    int Water=100;
    EXPECT(Ecology::Irrigate(Damp,Water,500) && Water==30 && Damp.Moisture==100);
    EXPECT(!Ecology::Irrigate(Damp,Water,500) && Water==30);
    EXPECT(Use({A::Return,Can}));
    const FieldTarget Ripe{A::Pick,{K::Produce,0,1},0};
    EXPECT(!Use(Ripe));
    const OutdoorAir Summer{25,.65,1};
    Patch.Plots[0].Root.Growth=0;
    Patch.Plots[1].Root={};
    for (int I=0;I<2700;++I) Patch.Grow(Summer);
    EXPECT(Patch.Plots[0].Root.Growth==100 && Patch.Plots[1].Root.Growth==0);
    EXPECT(!Use({A::Pick,{K::Produce,0,0},0}) && !Use({A::Pick,{K::Produce,0,1},1}));
    EXPECT(Work.Begin(Ripe,S,Yard,Patch,true) && !Step(1,false) && !Patch.Seeds[0].Picked);
    Patch.Plots[0].Root.Growth=100;
    EXPECT(Patch.Finish(Ripe,S,Yard) && S.FieldHand.Matches(Ripe.Item) && Patch.Seeds[0].Picked==1);
    EXPECT(Patch.Plots[0].Root.Growth==83 && S.Home.Portions==9 && !Yard.Harvested);
    double Saved[32]{};
    const int Count=Patch.Fields();
    Patch.Tools[1].Water=450;
    EXPECT(Count<=32 && Patch.Write(Saved,Count,S.FieldHand));
    FieldItem Held;
    auto Copy=Unused;
    EXPECT(Copy.Read(Saved,Count,Held) && Copy.Read(Saved,Count,Held) && Held.Matches(Ripe.Item));
    EXPECT(Copy.Living(0)==0 && Copy.Living(1)==1 && Copy.Seeds[0].Picked==1);
    EXPECT(Copy.Plots[0].Root.Growth==83 && Copy.Plots[1].Covered && Copy.Tools[1].Water==450);
    EXPECT(!Copy.OnTray(Seed0) && Copy.OnTray(Held) && !Copy.OnTray({K::Produce,0,0}));
    Session Reload=S;
    Reload.FieldHand=Held;
    EXPECT(Copy.Finish({A::Return,Held},Reload,Yard) && !Copy.Finish(Ripe,Reload,Yard));
    EXPECT(!Copy.Read(Saved,Count-1,Held));
    Saved[2]=2;
    EXPECT(!Copy.Read(Saved,Count,Held) && Held.Matches(Ripe.Item));
    Saved[2]=1;
    Saved[3+4*Patch.Beds+2]=1;
    EXPECT(!Copy.Read(Saved,Count,Held) && Copy.Seeds[1].Bed==1);
    EXPECT(Patch.Finish({A::Return,Ripe.Item},S,Yard) && !Patch.Finish(Ripe,S,Yard));
    EXPECT(Patch.Finish({A::Lift,Ripe.Item},S,Yard) && Patch.Finish({A::Return,Ripe.Item},S,Yard));
    Patch.Plots[1].Root.Growth=100;
    EXPECT(Patch.Finish({A::Pick,{K::Produce,1},1},S,Yard));
    EXPECT(Patch.Living(1)<0 && Patch.Living(0)==0 && Patch.Seeds[0].Picked==1);
    EXPECT(Patch.Finish({A::Return,S.FieldHand},S,Yard));
    for (int Slot=0;Slot<=2;Slot+=2)
    {
        const FieldTarget Fruit{A::Pick,{K::Produce,0,Slot},0};
        EXPECT(!Patch.Finish(Fruit,S,Yard));
        for (int I=0;I<900;++I) Patch.Grow(Summer);
        EXPECT(Patch.Finish(Fruit,S,Yard) && Patch.Finish({A::Return,Fruit.Item},S,Yard));
        EXPECT(!Patch.Finish(Fruit,S,Yard));
    }
    EXPECT(Patch.Living(0)<0 && Patch.Living(1)<0 && !Patch.OnTray(Seed1));
    EXPECT(Work.Begin({A::Lift,Can},S,Yard,Patch,true));
    S.SetMinute(1440);
    EXPECT(Yard.AdvanceTo(S,Key,nullptr,nullptr,&Patch) && !Work.Continue(S,Yard,Patch,true));
    EXPECT(!S.Holding() && Work.Target.Use==A::None);
    return 0;
}
