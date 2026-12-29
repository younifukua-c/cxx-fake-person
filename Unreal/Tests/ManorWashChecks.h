#pragma once

// The Dusk trial day starts with a single available fixture. Use stock
// rules, no shortcut that moves a walker from the aisle to the station.
static int DigestionChecks()
{
    Family H;
    H.Task=Occupation::Drink;
    H.Advance(1,true,false,false,false);
    VERIFY(H.Drinks==12 && H.Resident.LiquidLoad==0);
    H.Advance(1,true,false,false,false);
    VERIFY(H.Drinks==11 && H.Resident.Bladder<19 && H.Resident.LiquidLoad>12);
    H.Course=2;
    H.Task=Occupation::Eat;
    H.Advance(18,true,false,false,false);
    VERIFY(H.Portions==8 && H.Resident.FoodLoad>7.91 && H.Resident.FoodLoad<7.93);

    // Reference: body-needs.js digest(24 water,18 food), nightNeeds,
    // 1/60 game minute after each daily food and water debit.
    Needs N;
    N.LiquidLoad=12.48;
    N.FoodLoad=7.92;
    const auto Near=[](double A,double B){ return A-B<.000001 && B-A<.000001; };
    for (int I=0; I<44*60; ++I) N.Tick(1./60,false,false,false);
    VERIFY(Near(N.Bladder,31.63763214) && Near(N.Bowel,19.22631071));
    VERIFY(Near(N.LiquidLoad,4.59113543) && Near(N.FoodLoad,6.18545269));
    for (int I=0; I<134*60; ++I) N.Tick(1./60,false,true,true);
    VERIFY(Near(N.Bladder,44.28233567) && Near(N.Bowel,26.98907959));
    VERIFY(Near(N.LiquidLoad,.21842181) && Near(N.FoodLoad,2.91360517));

    // N01 uses only the on-site effect. Neither an interrupted visit nor
    // switching the actor on load may finish the old interaction.
    {
        Walker Still{{21,37}};
        Washroom Visit;
        Needs Guest;
        Guest.Bladder=81;
        Guest.Bowel=75;
        Visit.HasBasin=Visit.Available=Visit.OnSite=true;
        Visit.Phase=VisitPhase::Extended;
        Visit.Advance(Still,Guest,0,Visit.Duration()-.1);
        Visit.Interrupt();
        VERIFY(!Visit.Occupied() && Guest.Bladder==81 && Guest.Bowel==75 && !Guest.HandsSoiled);
        Visit.OnSite=true;
        Visit.Phase=VisitPhase::Extended;
        Visit.Advance(Still,Guest,0,Visit.Duration());
        VERIFY(!Visit.Occupied() && !Guest.Bladder && !Guest.Bowel && Guest.HandsSoiled);
        Visit.OnSite=true;
        Visit.Phase=VisitPhase::Rinse;
        Visit.Advance(Still,Guest,0,.5);
        VERIFY(Guest.HandsSoiled && Visit.InUse());
        Visit.Advance(Still,Guest,0,.5);
        VERIFY(!Guest.HandsSoiled && !Visit.Occupied() && Still.Feet.X==21 && Still.Feet.Y==37);
        Guest.HandsSoiled=true;
        Visit.OnSite=true;
        Visit.Phase=VisitPhase::Rinse;
        Visit.RinseMinutes=Washroom::StationaryRinseSeconds*Session::MinutesPerSecond;
        Visit.Advance(Still,Guest,0,1);
        VERIFY(Guest.HandsSoiled && Visit.InUse());
        Visit.Interrupt();
        VERIFY(Guest.HandsSoiled && !Visit.Occupied() && Visit.Elapsed==0);
        Visit.OnSite=true;
        Visit.Phase=VisitPhase::Rinse;
        Visit.Advance(Still,Guest,0,4.6*Session::MinutesPerSecond);
        VERIFY(Guest.HandsSoiled && Visit.InUse());
        Visit.Advance(Still,Guest,0,.1*Session::MinutesPerSecond);
        VERIFY(!Guest.HandsSoiled && !Visit.Occupied());
    }

    Session Day,Copy;
    Day.Bath={Washroom::Approach(1151.75f,647.68f),true};
    Day.Start();
    Copy.Bath=Day.Bath;
    Day.Home.Player=N;
    Day.Home.Resident.Bowel=70;
    Day.Home.Resident.FoodLoad=6;
    Day.Home.Resident.LiquidLoad=9;
    Day.Step(14);
    VERIFY(Day.Bath.Phase==VisitPhase::Extended && Day.Bath.Elapsed>8);
    VERIFY(Day.Home.Resident.Bowel>70 && Day.Home.Resident.Bladder>18);
    float Data[Session::Fields];
    Day.Store(Data);
    VERIFY(Copy.Restore(Data) && Copy.Bath.Elapsed>8);
    VERIFY(Near(Day.Home.Player.FoodLoad,Copy.Home.Player.FoodLoad));
    VERIFY(Near(Day.Home.Resident.LiquidLoad,Copy.Home.Resident.LiquidLoad));
    Data[Session::RoomFields-1]=-1;
    VERIFY(!Copy.Restore(Data) && Copy.Bath.Phase==VisitPhase::Extended);
    Copy.Step(4);
    VERIFY(Copy.Home.Resident.Bladder<1 && Copy.Home.Resident.Bowel<1);
    VERIFY(Copy.Home.Resident.LiquidLoad>0 && Copy.Home.Resident.FoodLoad>0);
    VERIFY(Copy.Home.Player.Bladder>40 && Copy.Home.Player.Bowel>26);
    return 0;
}

static int WashroomChecks()
{
    Session S,Copy;
    float Data[Session::Fields];
    const auto Stand=Washroom::Approach(1151.75f,647.68f);
    S.Start();
    S.Home.Resident.Bladder=80;
    S.Step(15);
    VERIFY(!S.UseToilet() && S.Home.Resident.Bladder>=80 && S.Home.Task!=Occupation::Toilet);
    S.Bath={Stand,true};
    S.Start();
    Copy.Bath=S.Bath;
    VERIFY(S.Take() && Arrive(S) && !S.UseToilet() && S.Location==Place::Hand);
    S.Start();
    VERIFY(S.UseToilet() && !S.UseToilet());
    S.Step(.1f,{1,0});
    VERIFY(S.ToiletFree() && S.Path.Intent==Action::None);
    VERIFY(S.UseToilet());
    S.Home.Resident.Bladder=82;
    for (int I=0; I<120 && S.Bath.Elapsed<1; ++I)
    {
        S.Step(.1f);
        VERIFY(S.Home.Task!=Occupation::Toilet);
        S.Store(Data);
        VERIFY(Copy.Restore(Data));
    }
    VERIFY(S.Bath.ByPlayer && S.Bath.Elapsed>=1 && Distance(S.Player.Feet,Stand)<.01f);
    VERIFY(S.Home.Player.Bladder>18 && !S.Care() && !S.Take());
    S.Step(.1f,{1,0});
    VERIFY(S.Bath.Phase==VisitPhase::Leave && S.Home.Player.Bladder>18);
    S.Step(3);
    VERIFY(!S.Bath.ByPlayer && S.Home.Task==Occupation::Toilet && S.Home.Player.Bladder>18);
    Copy.Playing=false;
    Copy.Step(15);
    VERIFY(Copy.Bath.Elapsed==Data[Session::FamilyFields+1]);
    Copy.Playing=true;
    Copy.Step(5);
    VERIFY(Copy.Home.Player.Bladder<1 && Copy.Bath.Phase==VisitPhase::Leave);
    Copy.Step(4);
    VERIFY(Copy.Home.Resident.Bladder>82 && Copy.Home.Task==Occupation::Toilet);
    S.Start();
    VERIFY(S.UseToilet());
    S.Step(7);
    VERIFY(S.Bath.Elapsed>0 && S.Go(Hall));
    VERIFY(Arrive(S) && Distance(S.Player.Feet,Hall)<.1f && S.Home.Player.Bladder>18);
    // Interrupt work at the well, leave it pending until the same person is back.
    S.Start();
    for (int I=0; I<1000 && S.Home.Work<=1; ++I) S.Step(.1f);
    VERIFY(S.Home.Work>1 && Distance(S.Father.Feet,Well)<.1f);
    S.Home.Resident.Bladder=70;
    const double Worked=S.Home.Work;
    const float Pending=S.Rest;
    int Visits=0;
    bool Resumed=false;
    for (int I=0; I<650 && S.Home.Work<Worked+.001; ++I)
    {
        const double Before=S.Home.Resident.Bladder;
        const auto P=S.Father.Feet;
        S.Step(.1f);
        VERIFY(Distance(S.Father.Feet,P)<10.6f);
        if (S.Home.Resident.Bladder<Before)
        {
            ++Visits;
            VERIFY(Distance(P,Stand)<.01f);
        }
        if (S.Home.Task==Occupation::Toilet) VERIFY(S.Rest==Pending && !S.UseToilet());
        if (!S.Bath.Occupied()) continue;
        S.Store(Data);
        VERIFY(Copy.Restore(Data) && Copy.Bath.Phase==S.Bath.Phase && !Copy.Bath.ByPlayer);
        if (S.Bath.Elapsed>2 && !Resumed)
        {
            VERIFY(!S.Visible() && !S.Care() && !S.Follow() && Visits==0);
            Session Missing;
            VERIFY(!Missing.Restore(Data));
            S=Copy;
            Resumed=true;
            Data[6]+=10;
            VERIFY(!Copy.Restore(Data));
            S.Store(Data);
            Data[21]=1;
            VERIFY(!Copy.Restore(Data));
        }
    }
    VERIFY(Visits==1 && Resumed);
    VERIFY(S.Home.Work>Worked+.001 && Distance(S.Father.Feet,Well)<.1f);
    VERIFY(S.Home.Drinks==12 && S.Home.Portions==9);
    S.Start();
    S.Minute=1438;
    S.Home.Resident.Bladder=80;
    S.Step(24);
    VERIFY(S.Day==2 && S.Home.Resident.Bladder<3 && S.Home.Task==Occupation::Sleep);
    VERIFY(Distance(S.Father.Feet,SofaSide)<.1f);
    S.Start();
    S.Home.Resident.Bladder=78;
    Session Control=S;
    VERIFY(S.Follow());
    bool Private=false,Rejoined=false;
    for (int I=0; I<400; ++I)
    {
        S.Step(.1f);
        Control.Step(.1f);
        VERIFY(Distance(S.Father.Feet,Control.Father.Feet)<.001f);
        VERIFY(Walkable(S.Player.Feet,S.Passable()) && S.Watching);
        VERIFY(Distance(S.Player.Feet,S.Father.Feet)>34);
        if (S.Bath.InUse()) Private|=!S.Visible();
        if (Private && S.Visible() && !S.Bath.Occupied() && Distance(S.Father.Feet,S.Player.Feet)<110)
            Rejoined=true;
    }
    VERIFY(Private && Rejoined && S.Watch() && !S.Watching);
    return 0;
}

static int BasinChecks()
{
    Session S, Copy;
    float Data[Session::Fields];
    S.Bath={{1151.75f,683.68f},true};
    S.Start();
    VERIFY(!S.WashHands());
    S.Bath.Basin={1068.42f,678.28f};
    S.Bath.HasBasin=true;
    Copy.Bath=S.Bath;
    VERIFY(S.UseToilet() && Arrive(S));
    for (int I=0; I<110 && S.Bath.Occupied(); ++I) S.Step(.1f);
    VERIFY(S.Home.Player.HandsSoiled && !S.Bath.Occupied());
    VERIFY(S.WashHands() && !S.WashHands() && !S.UseToilet());
    for (int I=0; I<100 && S.Bath.Elapsed<=.1; ++I) S.Step(.05f);
    VERIFY(S.Bath.Phase==VisitPhase::Rinse && S.Home.Player.HandsSoiled);
    S.Store(Data);
    VERIFY(Copy.Restore(Data) && Copy.Bath.Phase==VisitPhase::Rinse && Copy.Home.Player.HandsSoiled);
    Data[Session::DigestFields]=2;
    VERIFY(!Copy.Restore(Data));
    S.Step(3,{1,0});
    VERIFY(S.Home.Player.HandsSoiled && !S.Bath.Occupied());
    const auto Before=Copy.Home.Player.Bladder;
    Copy.Step(4);
    VERIFY(!Copy.Home.Player.HandsSoiled && !Copy.Bath.Occupied() && Copy.Home.Player.Bladder>=Before);
    S.Start();
    S.Home.Resident.Bladder=85;
    for (int I=0; I<240 && S.Bath.Phase!=VisitPhase::Change; ++I) S.Step(.1f);
    VERIFY(S.Bath.Phase==VisitPhase::Change && S.Home.Resident.HandsSoiled);
    VERIFY(!S.UseToilet() && !S.WashHands() && !S.Go(S.Bath.Basin) && !S.Visible());
    S.Store(Data);
    VERIFY(Copy.Restore(Data) && !Copy.Visible());
    Copy.Step(5);
    VERIFY(!Copy.Home.Resident.HandsSoiled && !Copy.Bath.Occupied());
    return 0;
}

static int DividerChecks()
{
    Session Test,Copy;
    Test.Map={nullptr,[](const void*,Point,Point){return true;}};
    Test.Map.Divided=true;
    float Slot[Session::Fields];
    for (int I=0; I<Rooms::Count; ++I)
    {
        Test.Start();
        const auto A=Rooms::Approach(I,-1),B=Rooms::Approach(I,1);
        Test.Player.Feet=A;
        Test.Father.Feet=B;
        VERIFY(!Test.Visible() && !Test.Watch() && !Clear(A,B,false,Test.Map));
        VERIFY(Test.Slide(I));
        Test.Step(.2f);
        VERIFY(Test.Map.Gap[I]>.4f && Test.Map.Gap[I]<.6f);
        Test.Store(Slot);
        Copy.Map=Test.Map;
        VERIFY(Copy.Restore(Slot) && Copy.Map.Gap[I]==Test.Map.Gap[I] && Copy.Panels==Test.Panels);
        Slot[Session::HygieneFields+I+1]=1.5f;
        VERIFY(!Copy.Restore(Slot));
        Test.Step(.3f);
        VERIFY(Clear(A,B,false,Test.Map) && Clear(B,A,false,Test.Map));
        Test.Father.Feet=B;
        VERIFY(Test.Visible());
        Test.Panels=0;
        Test.Player.Feet=Rooms::Threshold(I);
        Test.Step(.6f);
        VERIFY(Test.Map.Gap[I]==1);
        Test.Player.Feet=B;
        Test.Step(.6f);
        VERIFY(Test.Map.Gap[I]==0 && !Clear(A,B,false,Test.Map));
    }
    VERIFY(Test.Sees(Test.Player.Feet));
    return 0;
}
