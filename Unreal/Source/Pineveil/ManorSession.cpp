#include "ManorSession.h"

namespace Manor
{
namespace
{
struct Visit { Point At; float Pause; Point Look; };
// Stops use the actual Dusk table aisle, window, well and entrance.
constexpr Visit Rounds[]={
    {{825,787},8,{-1,0}}, {{1026,1216},5,{0,-1}}, {Well,14,{-1,-1}},
    {Gate,11,{1,0}}, {{1380,1612},5,{0,1}}, {{753,1214},12,{0,-1}}
};
constexpr int Count=sizeof(Rounds)/sizeof(Rounds[0]);
static_assert(Count==Session::VisitCount);
constexpr float Speed=135, ResidentPace=105, Reach=72, KeepBack=97;
bool NearDoor(Point P) { return Distance(P,Sill)<38; }
void Move(Walker& Body, Point By)
{
    const float Travel=By.Length();
    if (Travel<.00001f) return;
    Body.Feet=Body.Feet+By;
    Body.Facing=By.Unit();
    Body.Travel+=Travel;
    Body.Moving=true;
}

// When a resident turns back down the same aisle, the follower yields the
// centre line. Never steer a player who is simply looking at the resident.
bool GiveWay(Walker& Follower,const Walker& Lead,bool Open,float Step)
{
    const Point Away=Follower.Feet-Lead.Feet;
    const float Gap=Away.Length();
    if (Gap>=88 || !Lead.Moving) return false;
    const Point Side={-Lead.Facing.Y,Lead.Facing.X};
    const float Across=Side.X*Away.X+Side.Y*Away.Y;
    const float Along=Lead.Facing.X*Away.X+Lead.Facing.Y*Away.Y;
    if (Along<=0 || Across*Across>=44*44) return false;
    const float Sign=Across<0 ? -1.f : 1.f;
    const Point Preferred=Side*Sign;
    const Point Options[]={Preferred,Preferred*(-1),Lead.Facing,Away.Unit()};
    for (const Point Direction : Options)
    {
        if (Gap<41 && Distance(Follower.Feet+Direction*Step,Lead.Feet)<Gap) continue;
        if (!Clear(Follower.Feet,Follower.Feet+Direction*Step,Open)) continue;
        // Do not oscillate at a wall. Back up if the opposite side cannot fit.
        if (Direction.X==-Preferred.X && Direction.Y==-Preferred.Y &&
            !Clear(Follower.Feet,Lead.Feet+Direction*44,Open)) continue;
        Move(Follower,Direction*Step);
        return true;
    }
    return false;
}
}

Calendar Date(int Day)
{
    constexpr int Days[]={31,28,31,30,31,30,31,31,30,31,30,31};
    int Index=(273+(Day-1)%365)%365;
    int Month=0;
    while (Index>=Days[Month]) { Index-=Days[Month]; ++Month; }
    return {1+(Day-1)/365,Month+1,Index+1};
}

SunArc SunAt(int Day,double Minute)
{
    // Same four day-length and elevation anchors as estate-calendar and
    // sunlight. Use a fractional day across midnight so the sky never jumps.
    struct Season { int Offset; float Hours, Peak; };
    constexpr Season Year[]={{0,11,.83f},{106,9,.56f},{196,12,.94f},{287,15,1.13f},{365,11,.83f}};
    const double D=(Day-1)%365+Minute/1440.;
    int I=0;
    while (I<3 && D>=Year[I+1].Offset) ++I;
    const auto A=Year[I],B=Year[I+1];
    const float T=float((D-A.Offset)/(B.Offset-A.Offset));
    const float Mix=T*T*(3-2*T);
    const float Span=60*(A.Hours+Mix*(B.Hours-A.Hours));
    return {float(Minute-720)/(Span*.5f),A.Peak+Mix*(B.Peak-A.Peak)};
}

bool Route::Set(Point From, Point To, bool Open, Action Reason)
{
    Point First;
    if (!NextBend(From,To,Open,First)) return false;
    Intent=Reason;
    Goal=To;
    Bend=First;
    return true;
}

bool Route::Advance(Walker& Body, bool Open, float Budget)
{
    if (Intent==Action::None) return false;
    if (!Open && Outside(Body.Feet)!=Outside(Goal)) { Intent=Action::None; return false; }
    const Point Delta=Bend-Body.Feet;
    const Point By=Delta.Length()<=Budget ? Delta : Delta.Unit()*Budget;
    if (!Clear(Body.Feet,Body.Feet+By,Open)) { Intent=Action::None; return false; }
    Move(Body,By);
    if (Distance(Body.Feet,Bend)>.02f) return false;
    if (Distance(Body.Feet,Goal)<.02f) { Intent=Action::None; return true; }
    if (!NextBend(Body.Feet,Goal,Open,Bend)) Intent=Action::None;
    return false;
}

void Session::Start() { *this=Session{}; Playing=true; }

bool Session::Visible() const
{
    if (Outside(Player.Feet)==Outside(Father.Feet)) return true;
    return Passable() && Distance(Player.Feet,Sill)<175 && Distance(Father.Feet,Sill)<175;
}

bool Session::Watch()
{
    if (!Playing || (!Watching && !Visible())) return false;
    Watching=!Watching;
    if (!Watching && Path.Intent==Action::Follow) Path={};
    if (Watching) LastSeen=Father.Feet;
    return true;
}

bool Session::Follow()
{
    if (!Playing || !Visible()) return false;
    Watching=true;
    LastSeen=Father.Feet;
    Path.Intent=Action::Follow;
    Repath=0;
    return true;
}

bool Session::Go(Point Destination)
{
    return Playing && Path.Set(Player.Feet,Destination,Passable(),Action::Walk);
}

bool Session::UseDoor()
{
    if (!Playing) return false;
    const Point To=Outside(Player.Feet) ? HandleOutside : HandleInside;
    return Path.Set(Player.Feet,To,Passable(),Door ? Action::Close : Action::Open);
}

bool Session::Take()
{
    if (!Playing || Location==Place::Hand) return false;
    const Point Stand=Location==Place::Tabletop ? TableStand : Cup;
    if (Distance(Player.Feet,Stand)<34 && Clear(Player.Feet,Stand,Passable()))
    {
        Path={}; Resolve(Action::Take); return true;
    }
    return Path.Set(Player.Feet,Stand,Passable(),Action::Take);
}

bool Session::Put(Point Destination)
{
    if (!Playing || Location!=Place::Hand) return false;
    const bool AtTable=Distance(Destination,Table)<25;
    const Point Stand=AtTable ? TableStand : Destination;
    if (!AtTable && (!Walkable(Stand,Passable()) || NearDoor(Stand))) return false;
    if (!Path.Set(Player.Feet,Stand,Passable(),Action::Put)) return false;
    Drop=AtTable ? Table : Destination;
    return true;
}

void Session::Resolve(Action Intent)
{
    if (Intent==Action::Open) Door=true;
    if (Intent==Action::Close && !NearDoor(Player.Feet) && !NearDoor(Father.Feet)) Door=false;
    if (Intent==Action::Take && Location!=Place::Hand && Distance(Player.Feet,Cup)<Reach)
        Location=Place::Hand;
    if (Intent==Action::Put && Location==Place::Hand && Distance(Player.Feet,Drop)<Reach)
    {
        Location=Distance(Drop,Table)<1 ? Place::Tabletop : Place::Ground;
        Cup=Drop;
    }
}

void Session::Live(float Dt)
{
    if (Rest>0) { Rest=Max(0,Rest-Dt); return; }
    const Visit& Job=Rounds[Stop];
    const bool Crossing=Outside(Job.At)!=Outside(Father.Feet);
    if (Crossing && !Passable())
    {
        const Point At=Outside(Father.Feet) ? HandleOutside : HandleInside;
        if (Distance(Father.Feet,At)<2) { Door=true; return; }
        if (Errand.Intent==Action::None || Distance(Errand.Goal,At)>.1f)
            Errand.Set(Father.Feet,At,false,Action::Walk);
        Errand.Advance(Father,false,ResidentPace*Dt);
        return;
    }
    if (Errand.Intent==Action::None || Distance(Errand.Goal,Job.At)>.1f)
        Errand.Set(Father.Feet,Job.At,Passable(),Action::Walk);
    if (Errand.Advance(Father,Passable(),ResidentPace*Dt))
    {
        Father.Facing=Job.Look.Unit();
        Rest=Job.Pause;
        Stop=(Stop+1)%Count;
    }
}

void Session::RefreshFollow()
{
    // At a blind corner follow only as far as the last visible position.
    if (Visible()) LastSeen=Father.Feet;
    const Point Target=LastSeen;
    if (Distance(Player.Feet,Target)<KeepBack && Outside(Player.Feet)==Outside(Target)
        && Clear(Player.Feet,Target,Passable())) return;
    if (Repath<=0 || Path.Intent!=Action::Follow)
    {
        if (!Path.Set(Player.Feet,Target,Passable(),Action::Follow)) { Path={}; return; }
        Repath=.2f;
    }
}

void Session::Walk(float Dt, Point Input)
{
    const float Budget=Speed*Dt;
    if (Input.Length()>.01f)
    {
        Path={};
        const Point By=Input.Unit()*Budget;
        if (Clear(Player.Feet,Player.Feet+By,Passable())) Move(Player,By);
        else if (Clear(Player.Feet,Player.Feet+Point{By.X,0},Passable())) Move(Player,{By.X,0});
        else if (Clear(Player.Feet,Player.Feet+Point{0,By.Y},Passable())) Move(Player,{0,By.Y});
        return;
    }
    const Action Intent=Path.Intent;
    if (Intent==Action::Follow)
    {
        Repath-=Dt;
        if (GiveWay(Player,Father,Passable(),Budget)) { Repath=0; return; }
        RefreshFollow();
        if (Distance(Player.Feet,LastSeen)<KeepBack && Outside(Player.Feet)==Outside(LastSeen)
            && Clear(Player.Feet,LastSeen,Passable())) return;
    }
    if (Intent==Action::Put && Distance(Player.Feet,Path.Goal)<31 &&
        Clear(Player.Feet,Path.Goal,Passable()))
    {
        Path={}; Resolve(Intent); return;
    }
    if (Path.Advance(Player,Passable(),Budget)) Resolve(Intent);
}

void Session::Step(float Seconds, Point Input)
{
    if (!Playing || !(Seconds>0)) return;
    // Bound each movement sweep, not the elapsed time. Consume the final
    // fraction now so a fast display never waits or jumps an extra tick.
    const double Due=double(Seconds)*StepsPerSecond;
    if (Due>2147483646.) return; // invalid input, would overflow the loop index
    const int Whole=int(Due);
    const int Steps=Whole+(Due>Whole ? 1 : 0);
    const double Start=Minute;
    int Midnights=0;
    Player.Moving=Father.Moving=false;
    for (int I=0; I<Steps; ++I)
    {
        const double End=I<Whole ? I+1 : Due;
        const float Dt=float((End-I)/StepsPerSecond);
        Minute=Start+End*(MinutesPerSecond/StepsPerSecond)-Midnights*1440.;
        if (Minute>=1440.-1.e-8)
        {
            ++Day;
            ++Midnights;
            Minute-=1440;
            if (Minute<0) Minute=0;
        }
        if (!Door && Opening>0 && (NearDoor(Player.Feet) || NearDoor(Father.Feet))) Door=true;
        Opening=Door ? Min(1,Opening+Dt*2) : Max(0,Opening-Dt*2);
        Live(Dt);
        Walk(Dt,Input);
    }
}
}
