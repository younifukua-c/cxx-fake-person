#pragma once
#include "ManorDishes.h"
#include "ManorFamily.h"

namespace Manor
{
enum class Action { None, Walk, Take, Put, Open, Close, Follow, Toilet, Wash, SlideMain, SlideSecond, SlideBath, Dish, Clean };
enum class Place : unsigned { Tabletop, Hand, Ground, Kitchen };
// An N01 carry references a scene instance, never another copy of the item.
struct FieldItem
{
    enum class Kind { Empty, Seed, Can, Produce };
    Kind Type=Kind::Empty;
    int Index=0, Slot=0;
    bool Matches(FieldItem B) const { return Type==B.Type && Index==B.Index && Slot==B.Slot; }
};
struct Walker
{
    Point Feet;
    Point Facing{0,-1};
    float Travel = 0;
    bool Moving = false;
    void Move(Point By);
};
enum class VisitPhase : int { Idle, Enter, Using, Extended, Leave, ToBasin, Rinse, FromBasin, Change };
// The shared room and its two fixtures have one occupant. Fixture
// locations come from the loaded scene, never from a player save.
struct Washroom
{
    static constexpr float Radius=18, HalfHeight=82, CenterHeight=90;
    static constexpr int Intervals=24;
    double Duration() const { return Phase==VisitPhase::Rinse ? RinseMinutes : Phase==VisitPhase::Extended ? 14 : 8; }
    bool InUse() const { return Phase==VisitPhase::Using || Phase==VisitPhase::Extended || Phase==VisitPhase::Rinse; }
    Point Stand;
    bool Available=false;
    VisitPhase Phase=VisitPhase::Idle;
    bool ByPlayer=false;
    double Elapsed=0;
    Point Basin{};
    bool HasBasin=false;
    bool OnSite=false;
    Point Junction=DiningAisle;
    // Dusk retains its original visit duration, including in-progress saves.
    // N01 budgets the stationary interval of the reference motion once on arrival.
    double RinseMinutes=1;
    static constexpr double StationaryRinseSeconds=(328.-47.)/60.;
    bool AtSink() const { return Phase>=VisitPhase::ToBasin; }
    Point Fixture() const { return AtSink() ? Basin : Stand; }
    bool Private(Point P) const;
    void Interrupt();
    void BeginPlayer(Walker& Player,bool Wash,bool HasRooms,bool Long);
    static Point Approach(float X,float Front) { return {X,Front+2*Radius}; }
    bool Occupied() const { return Phase!=VisitPhase::Idle; }
    bool Valid(Point Feet) const;
    void Advance(Walker& Body,Needs& Person,float Budget,double Minutes);
};
struct Route
{
    Action Intent = Action::None;
    Point Goal, Bend;
    bool Set(Point From, Point To, bool Open, Action Reason, Survey Map);
    bool Advance(Walker& Body, bool Open, float Budget, Survey Map);
};
struct Calendar
{
    int Year, Month, Day;
};
Calendar Date(int Day);
struct SunArc
{
    float FromNoon, PeakRadians;
};
SunArc SunAt(int Day,double Minute);

class Session
{
public:
    Walker Player{Hall,{0,-1}}, Father{{735,1212},{1,0}};
    Survey Map;
    bool HasDrainBoard=false;
    Family Home;
    ArmFit PlayerFit=TrialPlayer, ResidentFit=AdultFit;
    Washroom Bath;
    Route Path, Errand;
    Point Cup=Table;
    Place Location=Place::Tabletop;
    DishRack Dishes;
    bool HasRack=false;
    // The entry has loose grit over a damp print. One shared patch, no
    // separate player and resident copies of a cleaning job.
    static constexpr Point Mat{1018,1208}, MatStand{980,1196};
    static constexpr float StrokeTime=3;
    int Soil=0;
    float Brushing=0, Sweeping=0;
    bool Returning=false;
    int Needed() const { return Soil==2 ? Storage::Broom : Soil==1 ? Storage::Mop : -1; }
    bool CanClean() const { return HasRack && Soil>0 && Dishes.Held()==Needed() && !Outside(Player.Feet) && Sees(Mat); }
    bool Clean();
    FieldItem FieldHand;
    bool Holding() const { return Location==Place::Hand || Dishes.Held()>=0 || FieldHand.Type!=FieldItem::Kind::Empty; }
    bool CanReadPlan() const { return Playing && Dishes.Held()==Storage::Plan; }
    bool Dish(int I,BowlPlace Destination,Point At={});
    bool Playing=false, Watching=false, Door=false;
    float Opening=0, Rest=3;
    int Stop=0, Day=1;
    double Minute=540;
    static constexpr int StepsPerSecond=90;
    static constexpr double MinutesPerSecond=1.5;
    bool Passable() const { return Opening >= 1.f; }
    static constexpr float CareRange=72;
    bool Visible() const;
    bool Watch();
    bool Follow();
    bool Care();
    bool UseToilet();
    bool WashHands();
    bool ToiletFree() const;
    bool CanCare() const { return Playing && !Holding() && Dishes.Loan()<0 && Together() && Home.CanHelp(); }
    bool Go(Point Destination);
    bool UseDoor();
    bool Slide(int Index);
    bool Sees(Point Target) const;
    unsigned Panels=0;
    bool Take();
    bool Put(Point Destination);
    void Step(float Seconds, Point Input={});
    // Both movement adapters use the same boundary for rolling over a day.
    bool SetMinute(double Value)
    {
        Minute=Value;
        if (Minute<1440.-1.e-8) return false;
        ++Day;
        Minute-=1440;
        if (Minute<0) Minute=0;
        return true;
    }
    static constexpr float ResidentPace=105;
    void Start();
    // Versioned value data only. No UE objects, callbacks or raw struct memory.
    static constexpr int Version=10;
    static constexpr int LegacyFields=22;
    static constexpr int FamilyFields=LegacyFields+Family::Fields;
    static constexpr int DigestFields=FamilyFields+2+2*Needs::DigestionFields;
    static constexpr int HygieneFields=DigestFields+2;
    static constexpr int RoomFields=HygieneFields+5;
    static constexpr int CrockeryFields=RoomFields+Crockery::Count*3;
    static constexpr int PlanFields=CrockeryFields+3;
    static constexpr int SettingFields=PlanFields+6;
    static constexpr int TaskFields=RoomFields+DishRack::Fields;
    static constexpr int Fields=TaskFields+3;
    static constexpr int VisitCount=6;
    void Store(float (&Data)[Fields]) const;
    bool Restore(const float (&Data)[Fields]) { return Restore(Data,Fields); }
    bool Restore(const float* Data,int Count);
private:
    Point LastSeen=Father.Feet;
    float Repath=0;
    Point Drop;
    Place CupDestination=Place::Ground;
    int DishId=-1;
    BowlPlace DishTo=BowlPlace::Shelf;
    void FinishDish();
    bool TendEntry(float Dt);
    void Brush(float Dt);
    bool Together() const;
    bool Approach(Point At,float Dt);
    void Live(float Dt,bool PlayerMoved);
    void VisitToilet(float Dt);
    void MovePanels(float Dt);
    bool CrossingBath(const Walker& Body) const;
    void Walk(float Dt, Point Input);
    void Resolve(Action Intent);
    void RefreshFollow();
};
}
