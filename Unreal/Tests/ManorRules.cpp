#include "ManorSession.h"
using namespace Manor;

#define VERIFY(Condition) do { if (!(Condition)) return __LINE__; } while(false)

static void Tick(Session& S, int Frames, Point Keys={})
{
    for (int I=0; I<Frames; ++I) S.Step(1.f/60,Keys);
}
static bool Arrive(Session& S)
{
    for (int I=0; I<1800 && S.Path.Intent!=Action::None; ++I) Tick(S,1);
    return S.Path.Intent==Action::None;
}
static bool Travel(Session& S,Point To)
{
    return S.Go(To) && Arrive(S) && Distance(S.Player.Feet,To)<.1f;
}

int main()
{
    Session S;
    Tick(S,300);
    VERIFY(S.Minute==540 && !S.Watch() && !S.UseDoor() && !S.Take());
    S.Start();
    for (int I=0; I<50; ++I) S.Step(.8f);
    VERIFY(S.Minute>599.999 && S.Minute<600.001);
    const float TravelAtTen=S.Father.Travel;
    S.Playing=false;
    S.Step(600);
    VERIFY(S.Father.Travel==TravelAtTen && S.Minute<600.001);
    S.Start();
    Tick(S,2400);
    VERIFY(S.Minute>599.999 && S.Minute<600.001);
    VERIFY(TravelAtTen-S.Father.Travel<3 && S.Father.Travel-TravelAtTen<3);
    S.Start();
    VERIFY(!S.Go(Gate) && !S.Go(Table));
    VERIFY(S.Watch());
    Tick(S,30,{1,0});
    VERIFY(S.Player.Feet.X>850 && S.Watching);
    Tick(S,300);
    VERIFY(S.Father.Travel>200 && S.Minute>548);
    VERIFY(S.Watch() && !S.Watching);
    VERIFY(S.Take() && Arrive(S) && S.Location==Place::Hand);
    VERIFY(!S.Take() && !S.Put(Sill));
    VERIFY(S.Put(Hall));
    Tick(S,30);
    Tick(S,1,{1,0});
    VERIFY(S.Location==Place::Hand && S.Path.Intent==Action::None);
    VERIFY(Travel(S,Hall));
    VERIFY(S.UseDoor() && Arrive(S));
    Tick(S,40);
    VERIFY(S.Passable() && Travel(S,Gate));
    VERIFY(S.Put(Well) && Arrive(S) && S.Location==Place::Ground && Distance(S.Cup,Well)<.01f);
    float Data[Session::Fields];
    {
        Session Clock,Reload;
        Clock.Start();
        Clock.Step(.007f);
        Clock.Store(Data);
        VERIFY(Data[0]==1 && Data[21]==0 && Reload.Restore(Data));
        Clock.Step(.006f);
        Reload.Step(.006f);
        VERIFY(Reload.Minute>540 && Reload.Minute-Clock.Minute<.00001 && Clock.Minute-Reload.Minute<.00001);
        Data[0]=3;
        VERIFY(!Reload.Restore(Data));
        Clock.Start();
        Clock.Step(960);
        VERIFY(Clock.Day==2 && Clock.Minute==540 && Clock.Father.Travel>10000);
        const auto Winter=SunAt(107,720), Summer=SunAt(288,720);
        VERIFY(Winter.FromNoon==0 && Winter.PeakRadians<Summer.PeakRadians);
        VERIFY(SunAt(107,405).FromNoon<-1 && SunAt(288,405).FromNoon>-1);
        VERIFY(SunAt(1,540).FromNoon==SunAt(3651,540).FromNoon);
        VERIFY(Date(3651).Year==11 && Date(3651).Month==10);
    }
    S.Store(Data);
    Session L;
    VERIFY(L.Restore(Data) && L.Location==Place::Ground && Distance(L.Player.Feet,S.Player.Feet)<.01f);
    VERIFY(L.Take() && Arrive(L) && L.Location==Place::Hand);
    L.Store(Data);
    VERIFY(S.Restore(Data) && S.Location==Place::Hand);
    VERIFY(S.Put(Table) && Arrive(S) && S.Location==Place::Tabletop);
    VERIFY(S.UseDoor() && Arrive(S));
    Tick(S,42);
    VERIFY(!S.Door && !S.Go(Well));
    Data[11]=90;
    VERIFY(!S.Restore(Data) && S.Location==Place::Tabletop);
    Data[11]=0; Data[1]=-900;
    VERIFY(!S.Restore(Data));
    VERIFY(Date(1).Month==10 && Date(62).Month==12 && Date(93).Month==1 && Date(366).Year==2);
    S.Start(); S.Minute=1439.9; Tick(S,60);
    VERIFY(S.Day==2 && S.Minute<2);
    // A save on the last instant of a day must not round up and reject itself.
    S.Minute=1439.999999999;
    S.Store(Data);
    VERIFY(L.Restore(Data) && L.Day==2 && L.Minute>1439.99999 && L.Minute<1440);
    Tick(L,1);
    VERIFY(L.Day==3 && L.Minute<.1);
    Data[15]=float(Place::Ground);
    VERIFY(!L.Restore(Data) && L.Day==3);
    // The real Dusk probe used 100 ms steps after a pickup and reload.
    // The return path used to strand both walkers on the porch corner.
    S.Start();
    VERIFY(S.Take());
    for (int I=0; I<130 && S.Location!=Place::Hand; ++I) S.Step(.1f);
    S.Store(Data);
    VERIFY(S.Put(Table));
    S.Step(.1f);
    VERIFY(S.Location==Place::Tabletop && S.Restore(Data) && S.Watch());
    S.Step(.1f,{0,1});
    VERIFY(S.Follow());
    bool LeftHouse=false;
    bool BackInside=false;
    for (int I=0; I<1800; ++I)
    {
        S.Step(.1f);
        LeftHouse |= Outside(S.Player.Feet);
        VERIFY(Distance(S.Player.Feet,S.Father.Feet)>34);
        if (LeftHouse && !Outside(S.Player.Feet) && !Outside(S.Father.Feet)) BackInside=true;
    }
    VERIFY(LeftHouse && BackInside);
    for (int Rate=20; Rate<=100; Rate+=40)
    {
        S.Start();
        Session Control;
        Control.Start();
        VERIFY(S.Follow());
        int Cross=0;
        for (int I=0; I<Rate*85; ++I)
        {
            const Point Before=S.Player.Feet;
            const float Dt=1.f/Rate;
            S.Step(Dt);
            Control.Step(Dt);
            VERIFY(Distance(S.Father.Feet,Control.Father.Feet)<.001f);
            VERIFY(Distance(S.Player.Feet,S.Father.Feet)>34);
            VERIFY(Walkable(S.Player.Feet,S.Passable()) && Walkable(S.Father.Feet,S.Passable()));
            VERIFY(Distance(S.Player.Feet,Before)<=Dt*136);
            if (Outside(S.Player.Feet)!=Outside(Before)) ++Cross;
            if (I%Rate==0)
            {
                S.Store(Data);
                VERIFY(L.Restore(Data) && L.Stop==S.Stop && L.Door==S.Door);
            }
        }
        VERIFY(Cross>=2 && S.Father.Travel>2600 && S.Watching);
        Tick(S,1,{-1,0});
        VERIFY(S.Path.Intent==Action::None && S.Watching);
    }
    return 0;
}
