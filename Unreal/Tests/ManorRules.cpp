#include "ManorSession.h"
#include "ManorStride.h"
#include "ManorRooms.h"
#include "ManorFrame.h"
#include "ManorMeterBar.h"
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

#include "ManorWashChecks.h"
#include "ManorCleaningChecks.h"
#include "ManorContactChecks.h"
#include "ManorServiceChecks.h"

static int PlanChecks()
{
    Session S;
    S.Start();
    S.Map.Trace=[](const void*,Point,Point){ return true; };
    S.Map.Divided=true;
    constexpr int Plan=Storage::Plan;
    float Data[Session::Fields];
    S.Store(Data);
    VERIFY(!S.CanReadPlan() && S.Dish(Plan,BowlPlace::Held));
    Tick(S,4);
    Tick(S,1,{1,0});
    VERIFY(!S.CanReadPlan() && S.Dishes.Items[Plan].Place==BowlPlace::Shelf);
    VERIFY(S.Dish(Plan,BowlPlace::Held) && Arrive(S) && S.CanReadPlan());
    VERIFY(!S.Dish(24,BowlPlace::Held) && !S.Take() && !S.Dish(Plan,BowlPlace::Table));
    S.Store(Data);
    VERIFY(S.Restore(Data) && S.CanReadPlan());
    Data[0]=8;
    VERIFY(S.Restore(Data,Session::PlanFields) && S.CanReadPlan());
    VERIFY(S.Dishes.Items[Storage::Plate].Place==BowlPlace::Shelf &&
           S.Dishes.Items[Storage::Chopsticks].Place==BowlPlace::Shelf);
    S.Store(Data);
    Data[Session::RoomFields+3*24]=float(BowlPlace::Held);
    VERIFY(!S.Restore(Data) && S.CanReadPlan());
    Data[0]=7;
    VERIFY(S.Restore(Data,Session::CrockeryFields) && S.Dishes.Held()==24);
    VERIFY(!S.CanReadPlan() && S.Dishes.Items[Plan].Place==BowlPlace::Shelf);
    VERIFY(!S.Restore(Data) && S.Dishes.Held()==24);
    return 0;
}

static int SettingChecks()
{
    Session S;
    S.Start();
    S.Map.Trace=[](const void*,Point,Point){ return true; };
    S.Map.Divided=true;
    float Data[Session::Fields];
    const int Order[]={Storage::Plate,Storage::Chopsticks,24};
    for (const int I : Order)
    {
        VERIFY(S.Dish(I,BowlPlace::Held));
        Tick(S,2);
        Tick(S,1,{1,0});
        VERIFY(!S.Holding() && S.Dishes.Items[I].Place==BowlPlace::Shelf);
        VERIFY(S.Dish(I,BowlPlace::Held) && Arrive(S) && S.Dishes.Held()==I);
        VERIFY(!S.CanReadPlan() && !S.Take() && !S.Dish(Storage::Plan,BowlPlace::Held));
        S.Store(Data);
        VERIFY(S.Restore(Data) && S.Dishes.Held()==I);
        VERIFY(S.Dish(I,BowlPlace::Table) && Arrive(S) && !S.Holding());
        VERIFY(Distance(S.Dishes.At(I),Storage::Dining(I))<.01f);
    }
    S.Store(Data);
    VERIFY(S.Restore(Data));
    Data[Session::PlanFields+1]+=1;
    VERIFY(!S.Restore(Data) && S.Dishes.Items[Storage::Plate].Place==BowlPlace::Table);
    VERIFY(S.Dish(Storage::Plate,BowlPlace::Held) && Arrive(S));
    VERIFY(S.Dish(Storage::Plate,BowlPlace::Floor,Hall) && Arrive(S));
    VERIFY(S.Dish(Storage::Chopsticks,BowlPlace::Held) && Arrive(S));
    VERIFY(!S.Dish(Storage::Chopsticks,BowlPlace::Floor,Hall+Point{20,0}));
    VERIFY(S.Dish(Storage::Chopsticks,BowlPlace::Shelf) && Arrive(S));
    VERIFY(S.Dishes.Items[Storage::Plate].Place==BowlPlace::Floor);
    return 0;
}

static int CrockeryChecks()
{
    Session S;
    S.Start();
    int Tops=0;
    for (int I=0; I<Crockery::Count; ++I)
    {
        if (S.Dishes.Top(I)) ++Tops;
        else VERIFY(!S.Dish(I,BowlPlace::Held));
    }
    VERIFY(Tops==Crockery::Stacks && !S.Dish(-1,BowlPlace::Held));
    VERIFY(!S.Dish(Storage::Count,BowlPlace::Held) && !S.Dish(24,BowlPlace::Table));
    float Data[Session::Fields];
    S.Store(Data);
    const int A=Session::RoomFields+24*3;
    Data[A]=float(BowlPlace::Held);
    VERIFY(S.Restore(Data) && S.Dishes.Held()==24 && !S.Take() && !S.Dish(25,BowlPlace::Held));
    Data[A+3]=float(BowlPlace::Held);
    VERIFY(!S.Restore(Data) && S.Dishes.Held()==24);
    Data[A+3]=0;
    Data[15]=float(Place::Hand);
    VERIFY(!S.Restore(Data));
    S.Store(Data);
    Data[A]=float(BowlPlace::Table);
    Data[A+1]=Crockery::TableSpot.X;
    Data[A+2]=Crockery::TableSpot.Y;
    VERIFY(S.Restore(Data) && S.Dishes.Held()==-1 && S.Dishes.Top(16));
    for (int K=0; K<3; ++K) Data[A+3+K]=Data[A+K];
    VERIFY(!S.Restore(Data));
    Data[A+3]=float(BowlPlace::Held);
    Data[A+4]=Data[A+5]=0;
    VERIFY(S.Restore(Data) && !S.Dish(25,BowlPlace::Table));
    VERIFY(!S.Dish(25,BowlPlace::Floor,Sill));
    Data[0]=6;
    VERIFY(S.Restore(Data,Session::RoomFields) && !S.Holding() && !S.Dishes.Top(16));

    // Exercise input cancellation and the ownership transitions on a clear
    // floor. Only the separate UE scene run checks real furniture clearance.
    S.Map.Trace=[](const void*,Point,Point){ return true; };
    S.Map.Divided=true;
    VERIFY(S.Dish(24,BowlPlace::Held));
    Tick(S,5);
    Tick(S,1,{1,0});
    VERIFY(S.Path.Intent==Action::None && !S.Holding());
    VERIFY(S.Dish(24,BowlPlace::Held) && Arrive(S) && S.Dishes.Held()==24);
    VERIFY(S.Dish(24,BowlPlace::Table) && Arrive(S) && !S.Holding());
    VERIFY(S.Dish(24,BowlPlace::Held) && Arrive(S) && S.Dishes.Held()==24);
    VERIFY(S.Dish(24,BowlPlace::Floor,Hall) && Arrive(S) && !S.Holding());
    VERIFY(Distance(S.Player.Feet,Hall)>33 && Distance(S.Dishes.At(24),Hall)<.01f);
    S.Store(Data);
    VERIFY(S.Restore(Data) && S.Dishes.Items[24].Place==BowlPlace::Floor);
    VERIFY(S.Dish(24,BowlPlace::Held) && Arrive(S) && S.Dishes.Held()==24);
    VERIFY(S.Dish(24,BowlPlace::Shelf) && Arrive(S) && !S.Holding());
    VERIFY(S.Dishes.Items[24].Place==BowlPlace::Shelf);
    return 0;
}

// Captured from the earlier uncooked Dusk runs at pickup. A truncation
// of today's output alone cannot catch an accidental field reordering.
static int EarlierSaves()
{
    // Contract-1f177a1aca054ab083cfa659795da578/contract.bin
    constexpr float V1[]={
        1,650.804993f,691.883972f,-0.184802130f,-0.982775748f,621.861511f,
        809.111511f,1056.16785f,0.00330083375f,-0.999994576f,176.522141f,0,
        0,0,0,1,655.200012f,656.409973f,
        1,547,0.0500005633f,0
    };
    // Contract-e307bb4cb81f477eb8777b35f1c25b3c/contract.bin
    constexpr float V2[]={
        2,650.804993f,691.883972f,-0.184802130f,-0.982775748f,621.861511f,
        771.738281f,1038.51367f,0.207170427f,-0.978304863f,177.333435f,0,
        0,0,0,1,655.200012f,656.409973f,
        1,547,0.0500001051f,0,79.7943726f,77.7747879f,
        11.9153996f,16.5076008f,18.9241047f,79.7943726f,77.7747879f,11.9016333f,
        16.5076008f,18.9241047f,9,12,0,1,
        0,0,0,0,0,0,
        0
    };
    static_assert(sizeof(V1)==sizeof(float)*Session::LegacyFields);
    static_assert(sizeof(V2)==sizeof(float)*Session::FamilyFields);
    Session S;
    S.Bath={Washroom::Approach(1151.75f,647.68f),true};
    for (int Version=1; Version<=2; ++Version)
    {
        const auto Old=Version==1?V1:V2;
        const int Count=Version==1?Session::LegacyFields:Session::FamilyFields;
        VERIFY(S.Restore(Old,Count) && S.Location==Place::Hand && S.Bath.Available);
        VERIFY(S.Home.Resident.LiquidLoad==0 && S.Home.Player.FoodLoad==0 && !S.Bath.Occupied());
        VERIFY(!S.Home.Player.HandsSoiled && !S.Home.Resident.HandsSoiled);
        float New[Session::Fields];
        S.Store(New);
        for (int I=1; I<Count; ++I) VERIFY(New[I]==Old[I]);
        VERIFY(S.Put(Table) && Arrive(S) && S.Location==Place::Tabletop);
    }
    return 0;
}

int main()
{
    const float Screens[][2]={{480,270},{1280,720},{1600,900},{1920,1080},{2560,1080},{7680,4320}};
    for (const auto& Screen : Screens)
    {
        const float Scale=Max(.5f,Min(Screen[0]/1600,Screen[1]/900));
        const MeterBar Bar(Screen[0],Scale);
        VERIFY(Bar.Left>=338*Scale || Bar.Top>62*Scale);
        VERIFY(Bar.Left+Bar.Count*Bar.Cell<=Screen[0]);
        VERIFY(Bar.Hit(Bar.Left-1,Bar.Top)==-1 && Bar.Hit(Bar.Left,Bar.Top+Bar.Height)==-1);
        for (int I=0; I<Bar.Count; ++I)
            VERIFY(Bar.Hit(Bar.Left+(I+.5f)*Bar.Cell,Bar.Top+Bar.Height*.5f)==I);
    }
    {
        Walker Body{};
        GroundMotion Motion;
        Motion.Track(Body,{40,0},false,.02f);
        Body.Facing={-1,0};
        VERIFY(Motion.ForPose(Body).Facing.X==1 && Body.Facing.X==-1);
        Motion.Track(Body,{40,0},false,.02f);
        VERIFY(!Body.Moving && Motion.ForPose(Body).Moving && Motion.WalkCm==40);
        Motion.Track(Body,{40,0},true,.02f);
        VERIFY(!Motion.ForPose(Body).Moving && Motion.ForPose(Body).Facing.X==-1);
        Motion.Track(Body,{40,2},false,.02f);
        const auto Restart=Motion.ForPose(Body);
        VERIFY(Body.Travel==42 && Restart.Travel==2 && Restart.Facing.Y==1);
        Walker Fresh{};
        Fresh.Move({0,2});
        VERIFY(Pose(Restart,false).Frame==Pose(Fresh,false).Frame);
        VERIFY(Motion.ForPose(Body).Travel==2 && Body.Travel==42);
        Walker Peer{};
        GroundMotion Separate;
        Separate.Track(Peer,{3,4},false,.02f);
        Motion.Track(Body,{40,2},false,.11f);
        VERIFY(!Motion.ForPose(Body).Moving && Separate.ForPose(Peer).Travel==5);
        Motion.Track(Body,{40,4},false,.02f);
        Motion={};
        VERIFY(!Motion.ForPose(Body).Moving && Body.Travel==44);
    }
    if (const int Failed=ServiceChecks()) return 8000+Failed;
    if (const int Failed=FittedChecks()) return 7000+Failed;
    if (const int Failed=PlanChecks()) return 4000+Failed;
    if (const int Failed=CrockeryChecks()) return 3000+Failed;
    if (const int Failed=SettingChecks()) return 5000+Failed;
    if (const int Failed=CleaningChecks()) return 6000+Failed;
    if (const int Failed=EarlierSaves()) return Failed;
    if (const int Failed=DigestionChecks()) return 1000+Failed;
    if (const int Failed=WashroomChecks()) return 1000+Failed;
    if (const int Failed=BasinChecks()) return 1000+Failed;
    if (const int Failed=DividerChecks()) return 2000+Failed;
    {
        // This stub deliberately has no walls. The moving leaf and the
        // porch perimeter still cannot be bypassed by selecting a far point.
        const Survey Empty{nullptr,[](const void*, Point, Point){ return true; }};
        VERIFY(Entry::Swept({1076,1281}) && !Entry::Swept(HandleInside));
        VERIFY(Entry::Threshold(Sill) && !Entry::Threshold(Entry::Hinge));
        VERIFY(!Clear(HandleInside,HandleOutside,false,Empty));
        // The well return crossed a wide-open panel in the offline replay.
        const Point Mid{1018.8833f,1269.151f}, Tip{991.1157f,1215.0579f};
        const Survey Sources[]={{},Empty};
        for (Survey Map : Sources)
        {
            VERIFY(!Clear(Mid,Mid,true,Map));
            VERIFY(!Clear(Tip,Tip,true,Map));
            VERIFY(Clear(HandleInside,HandleInside,true,Map));
        }
        VERIFY(Distance(HandleInside,Entry::Hinge)>Entry::Width+40);
        VERIFY(Clear({1076,1281},HandleOutside,true,Empty));
        VERIFY(!Clear({960,1285},{1080,1285},true,Empty));
        VERIFY(!Clear(HandleOutside,Well,true,Empty));
        Session Trip;
        Trip.Map=Empty;
        Trip.Start();
        VERIFY(Trip.Take() && Arrive(Trip) && Trip.Location==Place::Hand);
        VERIFY(!Trip.Put(DrainBoard));
        Trip.HasDrainBoard=true;
        VERIFY(Trip.Put(DrainBoard));
        Tick(Trip,5,{0,1});
        VERIFY(Trip.Location==Place::Hand && Trip.Path.Intent==Action::None);
        VERIFY(Trip.Put(DrainBoard) && Arrive(Trip) && Trip.Location==Place::Kitchen);
        VERIFY(Distance(Trip.Player.Feet,KitchenStand)<.02f);
        float Slot[Session::Fields];
        Trip.Store(Slot);
        Session Resume;
        Resume.Map=Empty;
        VERIFY(!Resume.Restore(Slot));
        Resume.HasDrainBoard=true;
        VERIFY(Resume.Restore(Slot) && Resume.Take() && Resume.Location==Place::Hand);
        Slot[16]+=5;
        VERIFY(!Resume.Restore(Slot) && Resume.Location==Place::Hand);
    }
    Session S;
    Tick(S,300);
    VERIFY(S.Minute==540 && !S.Watch() && !S.UseDoor() && !S.Take());
    S.Start();
    {
        FrameReport Report;
        double Intervals[200];
        for (double& Span : Intervals) Span=10;
        Intervals[198]=20;
        Intervals[199]=80;
        VERIFY(Report.ReadSorted(Intervals,200));
        VERIFY(Report.TotalMs==2080 && Report.LowOne==20 && Report.Worst==80);
        VERIFY(Report.P50==10 && Report.P95==10 && Report.P99==10);
        VERIFY(Report.Over60==2 && Report.Over30==1);
        VERIFY(Report.ReadSorted(Intervals+199,1) && Report.LowOne==12.5);
        Intervals[0]=11;
        VERIFY(!Report.ReadSorted(Intervals,200) && !Report.ReadSorted(nullptr,0));
        FrameClock Frame;
        auto Run=[&](float Dt,bool Focus=true,bool Paused=false)
        {
            if (Frame.Accept(Focus,Paused,Dt)) S.Step(Dt,{1,0});
        };
        Run(600);
        Run(.8f,false);
        Run(2);
        Run(3600,true,true);
        Run(.7f);
        Frame.Suspend(); // lost and regained activation without a background tick
        Run(1);
        VERIFY(S.Minute==540 && S.Father.Travel==0 && S.Player.Travel==0);
        for (int I=0; I<50; ++I) Run(.8f);
        VERIFY(S.Minute>599.999 && S.Minute<600.001);
        Run(86400);
        S.Step(86400);
        Run(1);
        VERIFY(S.Minute>601.499 && S.Minute<601.501);
    }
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
        VERIFY(Data[0]==Session::Version && Data[21]==0 && Reload.Restore(Data));
        for (int V=5; V<=6; ++V)
        {
            Data[0]=float(V);
            VERIFY(!Reload.Restore(Data) && Reload.Restore(Data,Session::RoomFields));
        }
        Data[0]=4;
        VERIFY(!Reload.Restore(Data) && Reload.Restore(Data,Session::HygieneFields));
        Data[0]=3;
        VERIFY(!Reload.Restore(Data) && Reload.Restore(Data,Session::DigestFields));
        Data[0]=2;
        VERIFY(!Reload.Restore(Data) && Reload.Restore(Data,Session::FamilyFields));
        VERIFY(Reload.Home.Portions==Clock.Home.Portions && !Reload.Bath.Occupied());
        Data[0]=1;
        VERIFY(!Reload.Restore(Data));
        VERIFY(Reload.Restore(Data,Session::LegacyFields) && Reload.Home.Portions==9);
        Clock.Step(.006f);
        Reload.Step(.006f);
        VERIFY(Reload.Minute>540 && Reload.Minute-Clock.Minute<.00001 && Clock.Minute-Reload.Minute<.00001);
        Data[0]=Session::Version+1;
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
    {
        Session Day,Copy;
        Day.Start();
        VERIFY(!Day.Care());
        Day.Step(.22f,{-1,0});
        VERIFY(Day.Care() && !Day.Care());
        Day.Step(.4f);
        Day.Store(Data);
        VERIFY(Copy.Restore(Data) && Copy.Home.Helping);
        Day.Step(.08f,{1,0});
        VERIFY(!Day.Home.Helping && Day.Home.Care==0);
        Copy.Step(2.3f);
        VERIFY(!Copy.Home.Helping && Copy.Home.Resident.Fatigue<Day.Home.Resident.Fatigue-9);
        VERIFY(Copy.Home.Player.Fatigue>Day.Home.Player.Fatigue);
        Day.Start();
        bool InService=false, Napped=false, Slept=false;
        for (int I=0; I<960; ++I)
        {
            Day.Step(1);
            const auto& Home=Day.Home;
            if (Home.Done>0) VERIFY(Distance(Day.Father.Feet,MealSeat)<.1f);
            if (!InService && Home.Task==Occupation::Eat && Home.Done>3)
            {
                VERIFY(Home.Portions==9 && !Home.Meals);
                InService=true;
                Day.Store(Data);
                VERIFY(Copy.Restore(Data));
                Copy.Playing=false;
                Copy.Step(120);
                VERIFY(Copy.Home.Portions==9 && Copy.Home.Done==Data[Session::LegacyFields+17]);
                Copy.Playing=true;
                Copy.Step(13);
                VERIFY(Copy.Home.Portions==8 && Copy.Home.Meals==2);
                Data[Session::LegacyFields+10]=-1;
                VERIFY(!Copy.Restore(Data) && Copy.Home.Portions==8);
            }
            if (Distance(Day.Father.Feet,SofaSide)<.1f)
            {
                Napped|=Home.Task==Occupation::Rest;
                Slept|=Home.Task==Occupation::Sleep;
            }
            if (Day.Day==1 && Day.Minute>=1320)
                VERIFY(Home.Meals==6 && Home.Work>0 && Home.Drinks<12);
        }
        VERIFY(InService && Napped && Slept);
        VERIFY(Day.Day==2 && Day.Home.Meals==1 && Day.Home.Portions==6);
        VERIFY(Day.Home.Player.Sleepiness>Day.Home.Resident.Sleepiness);
        VERIFY(Day.Home.Player.Water<Day.Home.Resident.Water);
        Day.Store(Data);
        VERIFY(Copy.Restore(Data) && Copy.Home.Meals==1);
        Copy.Step(960);
        VERIFY(Copy.Day==3 && Copy.Home.Meals==1 && Copy.Home.Portions==3);
        Copy.Home.Portions=0;
        Copy.Step(960);
        VERIFY(Copy.Home.Portions==0 && Copy.Home.Meals==0);
        // Interrupt an actual well visit, resume after lunch and reload.
        Day.Start();
        for (int I=0; I<1000 && Day.Home.Work<=1; ++I) Day.Step(.1f);
        VERIFY(Day.Home.Work>1 && Distance(Day.Father.Feet,Well)<.1f);
        Day.Minute=720;
        Day.Step(3);
        const auto Pending=Day.Rest;
        Day.Store(Data);
        VERIFY(Copy.Restore(Data) && Pending>0 && Copy.Home.Task==Occupation::Eat);
        const double Worked=Copy.Home.Work;
        // Lunch interrupts the outbound shift. The 13:00–13:55 break
        // intervenes before the return walk can reach the well.
        bool BreakAtSofa=false;
        while (Copy.Minute<14*60+30 && Copy.Home.Work==Worked)
        {
            VERIFY(Copy.Rest==Pending);
            BreakAtSofa|=Copy.Home.Task==Occupation::Rest && Distance(Copy.Father.Feet,SofaSide)<.1f;
            const double Before=Copy.Minute;
            Copy.Step(.1f);
            VERIFY(Copy.Minute>Before);
        }
        VERIFY(BreakAtSofa && Copy.Minute>=835);
        VERIFY(Copy.Home.Work>Worked && Copy.Home.Meals==2 && Distance(Copy.Father.Feet,Well)<.1f);
    }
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
