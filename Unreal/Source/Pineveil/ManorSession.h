#pragma once
#include "ManorFloor.h"

namespace Manor
{
enum class Action { None, Walk, Take, Put, Open, Close, Follow };
enum class Place : unsigned { Tabletop, Hand, Ground };
struct Walker
{
    Point Feet;
    Point Facing{0,-1};
    float Travel = 0;
    bool Moving = false;
};
struct Route
{
    Action Intent = Action::None;
    Point Goal, Bend;
    bool Set(Point From, Point To, bool Open, Action Reason);
    bool Advance(Walker& Body, bool Open, float Budget);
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
    Route Path, Errand;
    Point Cup=Table;
    Place Location=Place::Tabletop;
    bool Playing=false, Watching=false, Door=false;
    float Opening=0, Rest=3;
    int Stop=0, Day=1;
    double Minute=540;
    static constexpr int StepsPerSecond=90;
    static constexpr double MinutesPerSecond=1.5;
    bool Passable() const { return Opening >= .94f; }
    bool Visible() const;
    bool Watch();
    bool Follow();
    bool Go(Point Destination);
    bool UseDoor();
    bool Take();
    bool Put(Point Destination);
    void Step(float Seconds, Point Input={});
    void Start();
    // Versioned value data only. No UE objects, callbacks or raw struct memory.
    static constexpr int Version=1;
    static constexpr int Fields=22;
    static constexpr int VisitCount=6;
    void Store(float (&Data)[Fields]) const;
    bool Restore(const float (&Data)[Fields]);
private:
    Point LastSeen=Father.Feet;
    float Repath=0;
    Point Drop;
    void Live(float Dt);
    void Walk(float Dt, Point Input);
    void Resolve(Action Intent);
    void RefreshFollow();
};
}
