#pragma once
#include "ManorFloor.h"
#include "ManorFamily.h"

namespace Manor
{
enum class Action { None, Walk, Take, Put, Open, Close, Follow, Toilet };
enum class Place : unsigned { Tabletop, Hand, Ground, Kitchen };
struct Walker
{
    Point Feet;
    Point Facing{0,-1};
    float Travel = 0;
    bool Moving = false;
    void Move(Point By);
};
enum class VisitPhase : int { Idle, Enter, Using, Extended, Leave };
// One existing fixture and one approach swept by the level at bind time.
// Its position is never imported from a player save.
struct Washroom
{
    static constexpr float Radius=18, HalfHeight=82, CenterHeight=90;
    static constexpr int Intervals=24;
    double Duration() const { return Phase==VisitPhase::Extended ? 14 : 8; }
    bool InUse() const { return Phase==VisitPhase::Using || Phase==VisitPhase::Extended; }
    Point Stand;
    bool Available=false;
    VisitPhase Phase=VisitPhase::Idle;
    bool ByPlayer=false;
    double Elapsed=0;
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
    Washroom Bath;
    Route Path, Errand;
    Point Cup=Table;
    Place Location=Place::Tabletop;
    bool Playing=false, Watching=false, Door=false;
    float Opening=0, Rest=3;
    int Stop=0, Day=1;
    double Minute=540;
    static constexpr int StepsPerSecond=90;
    static constexpr double MinutesPerSecond=1.5;
    bool Passable() const { return Opening >= 1.f; }
    bool Visible() const;
    bool Watch();
    bool Follow();
    bool Care();
    bool UseToilet();
    bool ToiletFree() const;
    bool CanCare() const { return Playing && Location!=Place::Hand && Together() && Home.CanHelp(); }
    bool Go(Point Destination);
    bool UseDoor();
    bool Take();
    bool Put(Point Destination);
    void Step(float Seconds, Point Input={});
    void Start();
    // Versioned value data only. No UE objects, callbacks or raw struct memory.
    static constexpr int Version=3;
    static constexpr int LegacyFields=22;
    static constexpr int FamilyFields=LegacyFields+Family::Fields;
    static constexpr int Fields=FamilyFields+2+2*Needs::DigestionFields;
    static constexpr int VisitCount=6;
    void Store(float (&Data)[Fields]) const;
    bool Restore(const float (&Data)[Fields]) { return Restore(Data,Fields); }
    bool Restore(const float* Data,int Count);
private:
    static constexpr float ResidentPace=105;
    Point LastSeen=Father.Feet;
    float Repath=0;
    Point Drop;
    bool Together() const;
    bool Approach(Point At,float Dt);
    void Live(float Dt,bool PlayerMoved);
    void VisitToilet(float Dt);
    void Walk(float Dt, Point Input);
    void Resolve(Action Intent);
    void RefreshFollow();
};
}
