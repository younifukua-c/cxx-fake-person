#include "ManorEcology.h"
#include "ManorSession.h"
#include "ManorCrops.h"
#if !defined(__clang__)
#include <cmath>
#endif

namespace Manor
{
namespace Field
{
double Lesser(double A,double B) { return A<B?A:B; }
double Positive(double N) { return N>0?N:0; }
double Unit(double N) { return Lesser(1,Positive(N)); }
double Score(double N) { return Lesser(100,Positive(N)); }
long long Boundary(const Session& Clock)
{
    return (Clock.Day-1)*1440LL+int(Clock.Minute);
}
double Senior(const Hen& H) { return Unit((double(H.AgeDays)/H.LifespanDays-.65)/.35); }
double Loss(const Hen& H)
{
    const double Hunger=Positive(H.Hunger-72)*.65*1.25*(1+.48*H.Cold);
    const double Thirst=Positive(H.Thirst-48)*.72*1.24*(1+.5*H.Heat);
    return (Hunger+Thirst)*(1+H.Illness/180+.23*Senior(H));
}
}

void OutdoorBed::Soak(const OutdoorAir& Air)
{
    Moisture=Field::Score(Moisture+(Air.Rain>0 ? Air.Rain : -1./28));
}

void OutdoorBed::Grow(Plant Seed,const OutdoorAir& Air)
{
    using namespace Field;
    const bool Tomato=Seed==Plant::Tomato;
    const double Base=Tomato?10:4, Full=Tomato?22:14, Cool=Tomato?5:0, Freeze=Tomato?0:-4;
    const double Wet=Air.Rain>0 ? 1 : Lesser(1,Moisture*28);
    Soak(Air);
    const double Warm=Unit((Air.Degrees-Base)/(Full-Base));
    if (Air.Degrees<Cool && Growth>0)
    {
        const double Frost=Unit((Freeze-Air.Degrees)/6);
        const double Rate=(Unit((Cool-Air.Degrees)/(Cool-Freeze))+2*Frost)/1440;
        const double Exposure=Unit(1-Positive(.5-Chill)/Rate);
        Chill=Unit(Chill+Rate);
        Growth=Positive(Growth-Frost*Exposure/60);
    }
    else if (Wet>0 && Warm>0)
    {
        const double Recovery=Warm/720;
        const double Previous=Chill;
        Chill=Positive(Previous-Wet*Recovery);
        const double Stress=.5*(Previous+Chill)*Lesser(Wet,Previous/Recovery);
        Growth=Score(Growth+(Wet-.75*Stress)*Warm/(Tomato?26:17));
    }
}

Hen Hen::Arrive(unsigned Seed,int Generation)
{
    const auto Draw=[=](const char* Key){ return FarmDraw(Seed,"pen/hen1",Generation,Key); };
    return {Generation,int(365*(.65+.8*Draw("arrival"))),int(365*(6+4*Draw("lifespan"))),
        int(365*(4.4+2*Draw("retirement")))};
}

void Hen::Drink(double& Litres)
{
    if (!Alive() || Thirst<=0 || Litres<=0) return;
    const double Amount=Field::Lesser(Litres,Thirst/100);
    Litres-=Amount;
    Thirst=Field::Positive(Thirst-Amount*100);
}

void Hen::Round(const OutdoorAir& Air,int Day,bool Overnight,double& Litres)
{
    using namespace Field;
    if (!Alive()) return;
    const double Hot=Unit((Air.Degrees-24)/11)*(.65+.35*Air.Humidity);
    const double Chilly=Unit((7-Air.Degrees+Air.Rain*.86*8)/15);
    if (Hot>Heat) Heat=Hot;
    if (Chilly>Cold) Cold=Chilly;
    const double Strain=Unit((Hunger-67)/33)*(4+3*Chilly)+Unit((Thirst-34)/66)*(6+5*Hot);
    Illness=Score(Illness+Strain-(Hunger<=55 && Thirst<15?3:0));
    if (!Overnight && (Hunger>=90 || Thirst>=80))
    {
        // Accumulate only health actually lost, including the final bite.
        const double Cost=Lesser(Health,Loss(*this)/4);
        Health=Positive(Health-Cost);
        Damage+=Cost;
    }
    if (Alive())
    {
        Hunger=Score(Hunger+8*(1+.23*Chilly-.07*Hot));
        Thirst=Score(Thirst+12.5*(1+.92*Hot-.06*Chilly));
        Drink(Litres);
        if (Overnight)
        {
            const double Gain=Hunger<=55 && Thirst<=10 ? 9*(1-.55*Senior(*this)) : 0;
            Health=Score(Health-Positive(Loss(*this)-Damage)+Gain*(1-Illness/125));
            Cold=Heat=Damage=0;
            if (Alive() && ++AgeDays>=LifespanDays) Health=0;
        }
    }
    if (!Alive())
    {
        Died=Day;
        Cause=AgeDays>=LifespanDays ? HenLoss::Age : HenLoss::Deprivation;
    }
}

bool Hen::Lays(unsigned Seed,int Day,Quarter Season) const
{
    // Arrivals are adults. Apply the same half-year threshold even when
    // a younger hen is evaluated directly, before any production roll.
    constexpr int FirstLayAgeDays=(365+1)/2;
    if (AgeDays<FirstLayAgeDays || AgeDays>=LastLayDays) return false;
    if (Health<65 || Hunger>55 || Thirst>20 || Illness>=25 || LastMeal!=Day) return false;
    const double Years=Field::Positive(AgeDays/365.-2);
#if defined(__clang__)
    const double Rate=__builtin_pow(.78,Years);
#else
    const double Rate=std::pow(.78,Years);
#endif
    const double Remaining=Field::Unit((LastLayDays-AgeDays)/(365*1.5));
    return FarmDraw(Seed,"lay/hen1",Generation,nullptr,Day)<Rate*Remaining*(Season==Quarter::Winter?.55:1);
}

Ecology::Ecology(const Session& Clock,unsigned Seed)
    : Bird(Hen::Arrive(Seed,1)),Through(Field::Boundary(Clock)) {}

void Ecology::RainAndDrain(const OutdoorAir& Air)
{
    using namespace Field;
    // Thin surface film responds faster than the root zone. No new material
    // or texture allocation at a weather change.
    SurfaceWetness=Air.WetSurface(SurfaceWetness);
    Cistern+=Air.Rain*1.18/Session::MinutesPerSecond;
    if (Valve)
    {
        const double Flow=Lesser(Cistern,Lesser(TroughCapacity-Trough,1.6/Session::MinutesPerSecond));
        Cistern-=Flow;
        Trough+=Flow;
        if (Cistern<=0 || Trough>=TroughCapacity) Valve=false;
    }
    Cistern=Lesser(CisternCapacity,Cistern);
    Bird.Drink(Trough);
}

bool Ecology::AdvanceTo(const Session& Clock,unsigned Seed,Hen* Other,double* Bowl,Cultivation* Garden)
{
    if ((Other==nullptr)!=(Bowl==nullptr) ||
        (Other && (Other->Generation==Bird.Generation || Bowl==&Trough))) return false;
    if (Clock.Day<1 || !(Clock.Minute>=0 && Clock.Minute<1440)) return false;
    const long long End=Field::Boundary(Clock);
    // Session::Step accepts at most one day. A mismatched save should not
    // make the UI wait while millions of unrelated days are simulated.
    if (Through<0 || Through>End || End-Through>1440) return false;
    while (Through<End)
    {
        const int Day=Today();
        const OutdoorDay Sky=Outdoors(Seed,Day);
        int Minute=int(Through%1440);
        while (Through<End && Minute<1440)
        {
            RainAndDrain(Sky.At(Minute+.5));
            if (Nest.Phase==EggPhase::Pending && Trough>0) ResolveLay(Seed,Sky.Season);
            const auto BedAir=Sky.At((Minute/15)*15+7.5);
            if (Garden) Garden->Grow(BedAir);
            else
            {
                Tomatoes.Grow(Plant::Tomato,BedAir);
                Greens.Grow(Plant::Greens,BedAir);
            }
            ++Minute;
            ++Through;
            if (Minute==450 || Minute==735 || Minute==1050 || Minute==1440)
            {
                const OutdoorAir Air=Sky.At(Minute==1440?1320:Minute);
                Bird.Round(Air,Day,Minute==1440,Trough);
                if (Nest.Phase==EggPhase::Pending && (Minute==1440 || !Bird.Alive())) Nest={};
                if (Other) Other->Round(Air,Day,Minute==1440,*Bowl);
            }
        }
    }
    return true;
}

bool Ecology::SetValve(bool Open)
{
    if (Valve==Open || (Open && (Cistern<=0 || Trough>=TroughCapacity))) return false;
    Valve=Open;
    return true;
}

bool Hen::Feed(int Day,double& Grain)
{
    if (!Alive() || LastMeal==Day || Grain<1) return false;
    Grain-=1;
    LastMeal=Day;
    Hunger=Field::Positive(Hunger-40);
    return true;
}

bool Ecology::Scatter(unsigned Seed)
{
    const int Day=Today();
    if (!Bird.Feed(Day,Grain)) return false;
    // Feeding continues with a full nest. Never bank a second egg.
    if (Nest.Phase!=EggPhase::Laid && Nest.Day<Day && EggTaken<Day)
    {
        Nest={Day,Bird.Generation,EggPhase::Pending};
        if (Trough>0) ResolveLay(Seed,Outdoors(Seed,Day).Season);
    }
    return true;
}

void Ecology::ResolveLay(unsigned Seed,Quarter Season)
{
    if (Nest.Phase!=EggPhase::Pending) return;
    if (Nest.Day==Today() && Nest.Layer==Bird.Generation && Trough>0 && Bird.Lays(Seed,Nest.Day,Season))
        Nest.Phase=EggPhase::Laid;
    else Nest={};
}

bool Ecology::EggAvailable(unsigned) const
{
    return Nest.Phase==EggPhase::Laid;
}

bool Ecology::TakeEgg(unsigned Seed)
{
    if (!EggAvailable(Seed)) return false;
    Nest.Phase=EggPhase::Taken;
    EggTaken=Today();
    return true;
}

bool Ecology::LoseEgg(int Day,int Layer)
{
    if (Nest.Phase!=EggPhase::Laid || Nest.Day!=Day || Nest.Layer!=Layer) return false;
    Nest.Phase=EggPhase::Lost;
    return true;
}

bool Ecology::Clear()
{
    if (Bird.Alive() || Bird.Cleared) return false;
    if (Nest.Phase==EggPhase::Pending) Nest={};
    Bird.Cleared=Today();
    return true;
}

bool Ecology::Replace(unsigned Seed,int& StockHens)
{
    if (Bird.Alive() || !Bird.Cleared || StockHens<1) return false;
    --StockHens;
    Bird=Hen::Arrive(Seed,Bird.Generation+1);
    return true;
}

bool Ecology::HarvestMargin(unsigned Seed,double CompletedFood)
{
    const OutdoorDay Sky=Outdoors(Seed,Today());
    if (Harvested==Today() || !(CompletedFood>0) || Sky.Weather==Front::Frost || Sky.Season==Quarter::Winter)
        return false;
    const double Cut=Sky.Season==Quarter::Autumn?3.75:Sky.Season==Quarter::Summer?2.75:1.5;
    Grain=Field::Lesser(GrainCapacity,Grain+Cut*Field::Unit(CompletedFood/4)*(Sky.Weather==Front::Flood?.5:1));
    Harvested=Today();
    return true;
}

bool Ecology::Irrigate(OutdoorBed& Plot,int& Millilitres,int FullDose)
{
    if (Millilitres<=0 || FullDose<=0 || !(Plot.Moisture>=0 && Plot.Moisture<100)) return false;
    const double Missing=FullDose*((100-Plot.Moisture)/100);
    const int Whole=int(Missing);
    const int Needed=Whole+(!Whole || Missing-Whole>1.e-9);
    const int Pour=Millilitres<Needed ? Millilitres : Needed;
    if (!Pour) return false;
    Millilitres-=Pour;
    Plot.Moisture=Pour==Needed ? 100 : Field::Score(Plot.Moisture+100.*Pour/FullDose);
    return true;
}

bool Ecology::Irrigate(Plant Crop,int& Water)
{
    if (Crop!=Plant::Tomato && Crop!=Plant::Greens) return false;
    auto& Bed=Crop==Plant::Tomato ? Tomatoes : Greens;
    if (Bed.Moisture>=100) return false;
    if (!CanCharges)
    {
        if (Water<1) return false;
        --Water;
        CanCharges=4;
    }
    // The unbound legacy exercise measures full charges, never real litres.
    return Irrigate(Bed,CanCharges,1);
}
}
