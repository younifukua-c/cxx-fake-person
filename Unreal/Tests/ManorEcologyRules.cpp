#include "ManorEcology.h"
#include "ManorEcologySave.h"
#include "ManorSession.h"
using namespace Manor;
extern "C" int printf(const char*,...);

#define EXPECT(Cond) do { if (!(Cond)) return __LINE__; } while (false)
#include "ManorPenChecks.h"
static constexpr unsigned Seed=19;
static bool Close(double A,double B) { return A-B<1.e-7 && B-A<1.e-7; }

#include "ManorGroundChecks.h"
#include "ManorCropChecks.h"

static int Weather()
{
    // Reference values from temperature.climate, weather.forecast and
    // animal-life.js. Catch a shifted deck or shared random channel.
    EXPECT(Close(Outdoors(Seed,1).At(1247).Rain,.3591269837993076));
    EXPECT(Close(Outdoors(Seed,3).At(635).Rain,.01328055581318452));
    EXPECT(Close(Outdoors(Seed,107).At(635).Degrees,-.406133709197392));
    EXPECT(Close(Outdoors(Seed,288).At(635).Degrees,25.11263954896313));
    EXPECT(Close(FarmDraw(Seed,"lay/hen1",1,nullptr,276),.9374428642913699));
    EXPECT(Outdoors(Seed,2).Weather==Front::Frost);
    EXPECT(Outdoors(Seed,4).Weather==Front::Leak);
    EXPECT(Outdoors(Seed,6).Weather==Front::Flood);
    int Counts[4]={};
    for (int Day=1; Day<=365; ++Day)
    {
        const auto Sky=Outdoors(Seed,Day);
        EXPECT(Sky.Season==Outdoors(Seed,Day+365).Season);
        ++Counts[int(Sky.Season)];
        if (Date(Day).Month>=5 && Date(Day).Month<=9) EXPECT(Sky.Weather!=Front::Frost);
    }
    EXPECT(Counts[0]==90 && Counts[1]==92 && Counts[2]==92 && Counts[3]==91);
    return 0;
}

static int FrontAndFrost()
{
    Session Clock;
    Clock.Start();
    Clock.Minute=1240;
    Ecology Yard(Clock,Seed);
    Clock.Step(2);
    EXPECT(Yard.AdvanceTo(Clock,Seed) && Yard.SurfaceWetness>0 && Yard.SurfaceWetness<.2);
    const double Onset=Yard.SurfaceWetness;
    Clock.Minute=1254;
    EXPECT(Yard.AdvanceTo(Clock,Seed));
    const double Peak=Yard.SurfaceWetness;
    EXPECT(Peak>.4 && Peak<1 && Yard.Cistern>42 && Yard.Trough==15);
    EXPECT(Yard.Greens.Moisture>0 && Yard.Tomatoes.Moisture>0);
    Clock.Day=2;
    Clock.Minute=600;
    EXPECT(Yard.AdvanceTo(Clock,Seed) && Yard.SurfaceWetness<Peak && Yard.SurfaceWetness>0);
    printf("{\"surface\":[0,%.9f,%.9f,%.9f],",Onset,Peak,Yard.SurfaceWetness);
    const double Tank=Yard.Cistern;
    EXPECT(Yard.AdvanceTo(Clock,Seed) && Yard.Cistern==Tank);
    EXPECT(!Yard.HarvestMargin(Seed,4));
    Clock.Day=108;
    Ecology Flood(Clock,Seed);
    Clock.Minute=1010;
    EXPECT(Flood.AdvanceTo(Clock,Seed) && Flood.Tomatoes.Moisture==100);
    int Spare=1;
    EXPECT(!Flood.Irrigate(Plant::Tomato,Spare) && Spare==1 && Flood.CanCharges==0);
    Clock.Day=109;
    Clock.Minute=600;
    Ecology Winter(Clock,Seed);
    int Water=0;
    EXPECT(!Winter.Irrigate(Plant::Greens,Water));
    Water=1;
    for (int I=0; I<2; ++I)
    {
        EXPECT(Winter.Irrigate(Plant::Tomato,Water));
        EXPECT(!Winter.Irrigate(Plant::Tomato,Water));
        EXPECT(Winter.Irrigate(Plant::Greens,Water));
        EXPECT(!Winter.HarvestMargin(Seed,4));
        ++Clock.Day;
        EXPECT(Winter.AdvanceTo(Clock,Seed));
        EXPECT(Winter.Tomatoes.Growth==0 && Winter.Greens.Growth==0);
    }
    EXPECT(Water==0 && Winter.CanCharges==0);
    printf("\"twoColdDays\":[%.2f,%.2f],",Winter.Tomatoes.Growth,Winter.Greens.Growth);
    OutdoorBed Leaf{100,40,0};
    for (int I=0; I<1440; ++I) Leaf.Grow(Plant::Tomato,{-6,.8,0});
    EXPECT(Leaf.Chill==1 && Leaf.Growth<40 && Leaf.Growth>0);
    for (int I=0; I<1440; ++I) Leaf.Grow(Plant::Tomato,{22,.6,.1});
    EXPECT(Leaf.Chill==0 && Leaf.Growth>40);
    Water=100;
    for (;Clock.Day<246;)
    {
        Winter.Irrigate(Plant::Greens,Water);
        Winter.Irrigate(Plant::Tomato,Water);
        ++Clock.Day;
        EXPECT(Winter.AdvanceTo(Clock,Seed));
    }
    EXPECT(Winter.Tomatoes.Growth==100 && Winter.Greens.Growth==100 && Water>0);
    printf("\"summer\":[%.2f,%.2f],",Winter.Tomatoes.Growth,Winter.Greens.Growth);
    return 0;
}

static int Rations()
{
    Session Clock;
    Ecology Yard(Clock,Seed);
    EXPECT(Yard.Bird.AgeDays==291 && Yard.Bird.LifespanDays==2809);
    EXPECT(!Yard.TakeEgg(Seed) && !Yard.Clear());
    {
        Session Next;
        Ecology Unfed(Next,Seed);
        for (int I=0; I<2; ++I)
        {
            ++Next.Day;
            EXPECT(Unfed.AdvanceTo(Next,Seed) && !Unfed.TakeEgg(Seed));
            EXPECT(Unfed.Grain==4 && Unfed.Bird.Generation==1 && Unfed.EggTaken==0);
        }
    }
    EXPECT(Yard.Scatter(Seed) && !Yard.Scatter(Seed) && Yard.Grain==3 && Yard.Bird.Hunger==0);
    {
        Ecology Check=Yard;
        const auto CanLay=[&]{ return Check.Bird.Lays(Seed,Clock.Day,Outdoors(Seed,Clock.Day).Season); };
        Check.Bird.AgeDays=182;
        EXPECT(!CanLay() && Check.EggAvailable(Seed));
        Check.Bird.AgeDays=Check.Bird.LastLayDays;
        EXPECT(!CanLay() && Check.EggAvailable(Seed));
        Check.Bird.AgeDays=183;
        Check.Bird.Thirst=21;
        EXPECT(!CanLay() && Check.EggAvailable(Seed));
        Check.Bird.Thirst=0;
        Check.Bird.Illness=25;
        EXPECT(!CanLay() && Check.EggAvailable(Seed));
        Check.Bird.Illness=0;
        EXPECT(CanLay() && Check.TakeEgg(Seed));
    }
    EXPECT(Yard.TakeEgg(Seed) && !Yard.TakeEgg(Seed));
    Yard.Cistern=.5;
    Yard.Trough=0;
    EXPECT(Yard.SetValve(true) && !Yard.SetValve(true));
    Clock.Minute=541;
    EXPECT(Yard.AdvanceTo(Clock,Seed) && Yard.Cistern==0 && Yard.Trough==.5 && !Yard.Valve);
    EXPECT(!Yard.SetValve(true));
    Clock.Minute=735;
    EXPECT(Yard.AdvanceTo(Clock,Seed) && Close(Yard.Trough,.375) && Yard.Bird.Thirst==0);
    auto Hot=Yard.Bird, Cold=Hot;
    double A=1, B=1;
    Hot.Round({34,.8,0},1,false,A);
    Cold.Round({3,.8,.6},1,false,B);
    EXPECT(A<B && Hot.Hunger<Cold.Hunger);
    // Restore the same clock and value state, once in a single interval
    // and once over many small steps. No file or user slot is opened.
    Session Replay;
    float Save[Session::Fields];
    Clock.Store(Save);
    EXPECT(Replay.Restore(Save));
    Ecology Small(Replay,0);
    double Payload[EcologySave::Fields];
    unsigned Key=0;
    EXPECT(EcologySave::Store(Payload,EcologySave::Fields,Clock,Seed,Yard));
    EXPECT(EcologySave::Restore(Payload,EcologySave::Fields,Replay,Key,Small));
    EXPECT(Key==Seed && !Small.TakeEgg(Key) && !Small.Scatter(Key));
    for (int I=0; I<1440; ++I)
    {
        Replay.SetMinute(Replay.Minute+1);
        EXPECT(Small.AdvanceTo(Replay,Seed));
    }
    ++Clock.Day;
    EXPECT(Yard.AdvanceTo(Clock,Seed));
    EXPECT(Yard.Bird.AgeDays==292 && Yard.Bird.AgeDays==Small.Bird.AgeDays);
    EXPECT(Yard.Trough==Small.Trough && Yard.Cistern==Small.Cistern && Yard.SurfaceWetness==Small.SurfaceWetness);
    EXPECT(Yard.Bird.Hunger==Small.Bird.Hunger && Yard.Greens.Growth==Small.Greens.Growth);
    --Replay.Day;
    EXPECT(!Small.AdvanceTo(Replay,Seed));
    Yard.Trough=0;
    for (int I=0; I<10; ++I)
    {
        ++Clock.Day;
        EXPECT(Yard.AdvanceTo(Clock,Seed));
    }
    EXPECT(Yard.Bird.Cause==HenLoss::Deprivation && Yard.Grain==3);
    EXPECT(!Yard.TakeEgg(Seed) && !Yard.Scatter(Seed));
    int Hens=1;
    EXPECT(!Yard.Replace(Seed,Hens) && Hens==1);
    EXPECT(Yard.Clear());
    EXPECT(EcologySave::Store(Payload,EcologySave::Fields,Clock,Seed,Yard));
    EXPECT(EcologySave::Restore(Payload,EcologySave::Fields,Clock,Key,Small));
    EXPECT(!Small.Clear() && Small.Replace(Key,Hens));
    EXPECT(EcologySave::Store(Payload,EcologySave::Fields,Clock,Key,Small));
    EXPECT(EcologySave::Restore(Payload,EcologySave::Fields,Clock,Key,Yard));
    EXPECT(!Yard.Replace(Seed,Hens) && Hens==0 && Yard.Bird.Generation==2);
    return 0;
}

static int Archive()
{
    using Save=EcologySave;
    Session Clock;
    constexpr unsigned Large=0xFFFFFFFFu;
    Ecology Yard(Clock,Large),Before(Clock,Seed);
    int Water=1;
    EXPECT(Yard.Irrigate(Plant::Tomato,Water) && !Water && Yard.SetValve(true));
    EXPECT(Yard.HarvestMargin(Large,3) && Yard.Scatter(Large));
    double V[Save::Fields];
    unsigned Key=Seed;
    EXPECT(Save::Store(V,Save::Fields,Clock,Large,Yard));
    EXPECT(!Save::Restore(V,Save::Fields-1,Clock,Key,Before));
    const auto Reject=[&](int Index,double Bad)
    {
        const double Original=V[Index];
        V[Index]=Bad;
        const bool Accepted=Save::Restore(V,Save::Fields,Clock,Key,Before);
        V[Index]=Original;
        return !Accepted && Key==Seed && Before.Grain==4 && Before.CanCharges==0;
    };
    EXPECT(Reject(Save::Schema,Save::Version+1) && Reject(Save::Through,Yard.Through-1));
    EXPECT(Reject(Save::NestDay,2) && Reject(Save::Layer,2) && Reject(Save::Phase,.5));
    EXPECT(Reject(Save::Age,.5) && Reject(Save::Charges,4) && Reject(Save::Generation,0));
    EXPECT(Reject(Save::Cleared,1) && Reject(Save::Valve,2) && Reject(Save::Health,0));
    EXPECT(Reject(Save::Meal,2) && Reject(Save::Grain,-1) && Reject(Save::Surface,1.01));
    EXPECT(Save::Restore(V,Save::Fields,Clock,Key,Before) && Key==Large);
    EXPECT(Before.Valve && Before.CanCharges==3 && Before.Tomatoes.Moisture==100);
    EXPECT(!Before.Scatter(Key) && !Before.HarvestMargin(Key,4) && !Before.Irrigate(Plant::Tomato,Water));
    EXPECT(Before.AdvanceTo(Clock,Key) && Before.Grain==Yard.Grain && Before.Trough==Yard.Trough);
    Clock.Minute+=1;
    EXPECT(!Save::Store(V,Save::Fields,Clock,Key,Before));
    EXPECT(!Save::Restore(V,Save::Fields,Clock,Key,Before));
    EXPECT(Before.AdvanceTo(Clock,Key) && Yard.AdvanceTo(Clock,Large));
    EXPECT(Before.Trough==Yard.Trough && Before.Tomatoes.Moisture==Yard.Tomatoes.Moisture);
    return 0;
}

static int LongRun()
{
    Session Clock;
    Ecology Yard(Clock,Seed);
    int Hens=1, Winters=0, Eggs=0, Cuts=0, Replaced=0;
    for (; Clock.Day<=3650;)
    {
        if (!Yard.Bird.Alive())
        {
            EXPECT(Yard.Bird.Cause==HenLoss::Age && Yard.Clear());
            EXPECT(Yard.Replace(Seed,Hens));
            Replaced=Clock.Day;
        }
        EXPECT(Yard.Scatter(Seed));
        if (Yard.TakeEgg(Seed)) ++Eggs;
        EXPECT(!Yard.TakeEgg(Seed));
        EXPECT(!Yard.HarvestMargin(Seed,0));
        if (Yard.HarvestMargin(Seed,4)) ++Cuts;
        EXPECT(!Yard.HarvestMargin(Seed,4));
        if (Outdoors(Seed,Clock.Day).Season==Quarter::Winter) ++Winters;
        if (Yard.Trough<5) EXPECT(Yard.SetValve(true));
        ++Clock.Day;
        EXPECT(Yard.AdvanceTo(Clock,Seed));
        EXPECT(Yard.Grain>=0 && Yard.Grain<=Ecology::GrainCapacity);
        EXPECT(Yard.Cistern>=0 && Yard.Cistern<=Ecology::CisternCapacity);
        EXPECT(Yard.Trough>=0 && Yard.Trough<=Ecology::TroughCapacity);
        EXPECT(Yard.Bird.Health==100 || Yard.Bird.Cause==HenLoss::Age);
    }
    EXPECT(Hens==0 && Yard.Bird.Generation==2 && Winters==900);
    EXPECT(Eggs>1000 && Eggs<3000 && Cuts>1500 && Cuts<2750);
    printf("\"winterDays\":%d,\"eggDays\":%d,\"cuts\":%d,\"replacedOn\":%d}\n",Winters,Eggs,Cuts,Replaced);
    return 0;
}

int main()
{
    if (int Line=PenChecks()) return Line;
    if (int Line=Weather()) return Line;
    if (int Line=GroundChecks()) return Line;
    if (int Line=CropChecks()) return Line;
    if (int Line=FrontAndFrost()) return Line;
    if (int Line=Rations()) return Line;
    if (int Line=Archive()) return Line;
    return LongRun();
}
