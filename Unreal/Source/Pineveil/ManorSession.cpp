#include "ManorSession.h"
#include "ManorRooms.h"
#include "ManorPanels.inl"
#include "ManorDishes.inl"
#include "ManorCleaning.inl"
// Keep a single rule translation unit for UE and the existing pose sampler.
#include "ManorRoutine.inl"
#include "ManorWash.inl"

namespace Manor
{
namespace
{
constexpr float Speed=135, CareRange=72, KeepBack=97;
bool NearDoor(Point P) { return Distance(P,Sill)<38; }
}

void Walker::Move(Point By)
{
    const float Step=By.Length();
    if (Step<.00001f) return;
    Feet=Feet+By;
    Facing=By*(1.f/Step);
    Travel+=Step;
    Moving=true;
}

namespace
{
// When a resident turns back down the same aisle, the follower yields the
// centre line. Never steer a player who is simply looking at the resident.
bool GiveWay(Walker& Follower,const Walker& Lead,bool Open,float Step,Survey Map)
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
    // Along a wall even a slight component into the wall blocks a full
    // stride. Slide along its free axis until the other walker can pass.
    const Point AlongX=Point{Lead.Facing.X,0}.Unit();
    const Point AlongY=Point{0,Lead.Facing.Y}.Unit();
    const Point Options[]={Preferred,Preferred*(-1),Lead.Facing,Away.Unit(),AlongX,AlongY};
    for (const Point Direction : Options)
    {
        if (Direction.Length()<.01f) continue;
        if (Gap<41 && Distance(Follower.Feet+Direction*Step,Lead.Feet)<Gap) continue;
        if (!Clear(Follower.Feet,Follower.Feet+Direction*Step,Open,Map)) continue;
        // Do not oscillate at a wall. Back up if the opposite side cannot fit.
        if (Direction.X==-Preferred.X && Direction.Y==-Preferred.Y &&
            !Clear(Follower.Feet,Lead.Feet+Direction*44,Open,Map)) continue;
        Follower.Move(Direction*Step);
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

bool Route::Set(Point From, Point To, bool Open, Action Reason, Survey Map)
{
    Point First;
    if (!NextBend(From,To,Open,First,Map)) return false;
    Intent=Reason;
    Goal=To;
    Bend=First;
    return true;
}

bool Route::Advance(Walker& Body, bool Open, float Budget, Survey Map)
{
    if (Intent==Action::None) return false;
    if (!Open && Outside(Body.Feet)!=Outside(Goal)) { Intent=Action::None; return false; }
    const Point Delta=Bend-Body.Feet;
    const Point By=Delta.Length()<=Budget ? Delta : Delta.Unit()*Budget;
    if (!Clear(Body.Feet,Body.Feet+By,Open,Map)) { Intent=Action::None; return false; }
    Body.Move(By);
    if (Distance(Body.Feet,Bend)>.02f) return false;
    if (Distance(Body.Feet,Goal)<.02f) { Intent=Action::None; return true; }
    if (!NextBend(Body.Feet,Goal,Open,Bend,Map)) Intent=Action::None;
    return false;
}

void Session::Start()
{
    const auto Binding=Bath;
    const auto UserFit=PlayerFit, OtherFit=ResidentFit;
    const auto Scene=Map;
    const bool Kitchen=HasDrainBoard;
    const bool Cleaning=HasRack;
    *this=Session{};
    HasRack=Cleaning;
    Map={Scene.Owner,Scene.Trace};
    Map.Divided=Scene.Divided;
    Map.FurnitureAt=Scene.FurnitureAt;
    Map.Mounted=Scene.Mounted;
    Map.ArmClear=Scene.ArmClear;
    PlayerFit=UserFit;
    ResidentFit=OtherFit;
    Cup=Map.Parts().Cup();
    Bath.Junction=Map.Parts().Junction();
    HasDrainBoard=Kitchen;
    Bath.Stand=Binding.Stand;
    Bath.Available=Binding.Available;
    Bath.Basin=Binding.Basin;
    Bath.HasBasin=Binding.HasBasin;
    Playing=true;
}

bool Session::Visible() const
{
    if (Bath.Occupied() && !Bath.ByPlayer && Bath.Private(Father.Feet)) return false;
    if (Outside(Player.Feet)==Outside(Father.Feet)) return Sees(Father.Feet);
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
    LastSeen=Bath.Occupied() && !Bath.ByPlayer ? Bath.Junction : Father.Feet;
    Path.Intent=Action::Follow;
    Repath=0;
    return true;
}

bool Session::Go(Point Destination)
{
    if (Home.Task==Occupation::Toilet && Bath.Private(Destination)) return false;
    if (Playing && Bath.ByPlayer)
    {
        if (!Path.Set(Bath.OnSite?Player.Feet:Bath.Junction,Destination,Passable(),Action::Walk,Map)) return false;
        Bath.Interrupt();
        return true;
    }
    return Playing && Path.Set(Player.Feet,Destination,Passable(),Action::Walk,Map);
}

bool Session::UseDoor()
{
    if (!Playing || Bath.ByPlayer) return false;
    const Point To=Outside(Player.Feet) ? HandleOutside : HandleInside;
    return Path.Set(Player.Feet,To,Passable(),Door ? Action::Close : Action::Open,Map);
}

bool Session::Take()
{
    if (!Playing || Bath.ByPlayer || Holding()) return false;
    const Point Stand=Location==Place::Tabletop ? Map.Parts().Serve() : Location==Place::Kitchen ? Map.Parts().Rinse() : Cup;
    if (Home.Task==Occupation::Toilet && Bath.Private(Stand)) return false;
    if (Distance(Player.Feet,Stand)<.1f && Clear(Player.Feet,Stand,Passable(),Map))
    {
        Path={}; Resolve(Action::Take); return true;
    }
    return Path.Set(Player.Feet,Stand,Passable(),Action::Take,Map);
}

bool Session::Put(Point Destination)
{
    if (!Playing || Location!=Place::Hand) return false;
    const bool AtTable=Distance(Destination,Map.Parts().Cup())<25;
    const bool Kitchen=Distance(Destination,Map.Parts().BasinEdge())<.1f;
    if (Kitchen && !HasDrainBoard) return false;
    const Point Stand=AtTable ? Map.Parts().Serve() : Kitchen ? Map.Parts().Rinse() : Destination;
    if (Home.Task==Occupation::Toilet && Bath.Private(Stand)) return false;
    if (Map.Divided) for (int I=0; I<Rooms::Count; ++I) if (Rooms::InTrack(I,Stand)) return false;
    if (!AtTable && !Kitchen && (Entry::Swept(Stand) || NearDoor(Stand) ||
        !Dishes.Empty(BowlPlace::Floor,Stand))) return false;
    if (!Path.Set(Player.Feet,Stand,Passable(),Action::Put,Map)) return false;
    CupDestination=AtTable ? Place::Tabletop : Kitchen ? Place::Kitchen : Place::Ground;
    Drop=AtTable ? Map.Parts().Cup() : Destination;
    return true;
}

void Session::Resolve(Action Intent)
{
    if (Intent==Action::Dish) { FinishDish(); return; }
    if (Intent>=Action::SlideMain && Intent<=Action::SlideBath)
    {
        const int I=int(Intent)-int(Action::SlideMain);
        if (I!=Rooms::Bath || (!Bath.Occupied() && Home.Task!=Occupation::Toilet)) Panels^=1u<<I;
        return;
    }
    if ((Intent==Action::Toilet || Intent==Action::Wash) && ToiletFree() && !Holding())
    {
        Bath.BeginPlayer(Player,Intent==Action::Wash,Map.Divided,Home.Player.LongVisit());
    }
    if (Intent==Action::Open) Door=true;
    if (Intent==Action::Close && !Entry::Swept(Player.Feet) && !Entry::Swept(Father.Feet)) Door=false;
    if (Intent!=Action::Take && Intent!=Action::Put) return;
    const Point Target=Intent==Action::Take ? Cup : Drop;
    // A removed support cannot turn a pending placement into a floor drop.
    const auto Support=Intent==Action::Take ? Location : CupDestination;
    if (Support==Place::Tabletop && Distance(Target,Map.Parts().Cup())>.01f) return;
    if (Support==Place::Kitchen && (!HasDrainBoard || Distance(Target,Map.Parts().BasinEdge())>.1f)) return;
    const float Surface=Support==Place::Tabletop ? TableHeight :
        Support==Place::Kitchen ? DrainHeight : Height(Target);
    if (CheckContact(Map,PlayerFit,Day,Home.Player.Fatigue,Player.Feet,Target,Surface+5,EnamelHandle)
        !=Access::Ready) return;
    if (Intent==Action::Take && !Holding()) Location=Place::Hand;
    if (Intent==Action::Put && Location==Place::Hand)
    {
        Location=CupDestination;
        Cup=Drop;
    }
}

bool Session::Together() const
{
    return !Bath.Occupied() && Home.Task!=Occupation::Toilet &&
        Distance(Player.Feet,Father.Feet)<=CareRange && Clear(Player.Feet,Father.Feet,Passable(),Map);
}

bool Session::Care()
{
    if (!CanCare() || !Home.BeginCare(true)) return false;
    Path={};
    return true;
}

void Session::RefreshFollow()
{
    // At a blind corner follow only as far as the last visible position.
    if (Bath.Occupied() && !Bath.ByPlayer) LastSeen=Bath.Junction;
    else if (Visible()) LastSeen=Father.Feet;
    const Point Target=LastSeen;
    if (Distance(Player.Feet,Target)<KeepBack && Outside(Player.Feet)==Outside(Target)
        && Clear(Player.Feet,Target,Passable(),Map)) return;
    if (Repath<=0 || Path.Intent!=Action::Follow)
    {
        if (!Path.Set(Player.Feet,Target,Passable(),Action::Follow,Map)) { Path={}; return; }
        Repath=.2f;
    }
}

void Session::Walk(float Dt, Point Input)
{
    if (Path.Intent!=Action::Clean || Input.Length()>.01f) Brushing=0;
    const float Budget=Speed*Dt;
    if (Bath.ByPlayer)
    {
        if (Input.Length()>.01f)
        {
            Path={};
            Bath.Interrupt();
            if (!Bath.ByPlayer) return;
        }
        if (Map.Divided && !CrossingBath(Player)) return;
        Bath.Advance(Player,Home.Player,Budget,Dt*MinutesPerSecond);
        return;
    }
    if (Input.Length()>.01f)
    {
        Path={};
        const Point By=Input.Unit()*Budget;
        if (Clear(Player.Feet,Player.Feet+By,Passable(),Map)) Player.Move(By);
        else if (Clear(Player.Feet,Player.Feet+Point{By.X,0},Passable(),Map)) Player.Move({By.X,0});
        else if (Clear(Player.Feet,Player.Feet+Point{0,By.Y},Passable(),Map)) Player.Move({0,By.Y});
        return;
    }
    const Action Intent=Path.Intent;
    if (Intent==Action::Follow)
    {
        Repath-=Dt;
        if (GiveWay(Player,Father,Passable(),Budget,Map)) { Repath=0; return; }
        RefreshFollow();
        if (Distance(Player.Feet,LastSeen)<KeepBack && Outside(Player.Feet)==Outside(LastSeen)
            && Clear(Player.Feet,LastSeen,Passable(),Map)) return;
    }
    if (Home.Task==Occupation::Toilet && (Intent==Action::Take || Intent==Action::Put)
        && Bath.Private(Path.Goal)) { Path={}; return; }
    if (Path.Advance(Player,Passable(),Budget,Map))
    {
        if (Intent==Action::Clean) Brush(Dt);
        else Resolve(Intent);
    }
}

void Session::Step(float Seconds, Point Input)
{
    if (!Playing || !(Seconds>0)) return;
    // Bound each movement sweep, not the elapsed time. Consume the final
    // fraction now so a fast display never waits or jumps an extra tick.
    // Tests can explicitly advance a complete day. No caller should run
    // an unbounded catch-up loop, even if it bypasses the live frame clock.
    if (Seconds>1440./MinutesPerSecond) return;
    const double Due=double(Seconds)*StepsPerSecond;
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
        const bool Blocked=Entry::Swept(Player.Feet) || Entry::Swept(Father.Feet);
        if (!Blocked) Opening=Door ? Min(1,Opening+Dt*2) : Max(0,Opening-Dt*2);
        Map.Swinging=Opening>0 && Opening<1;
        if (Map.Divided) MovePanels(Dt);
        const bool ResidentOutside=Outside(Father.Feet);
        Live(Dt,Input.Length()>.01f || Path.Intent!=Action::None || Bath.ByPlayer);
        const Walker Before=Player;
        Walk(Dt,Input);
        if (Home.Task==Occupation::Toilet && ((!Bath.Private(Before.Feet) && Bath.Private(Player.Feet)) ||
            (Map.Divided && (Rooms::InTrack(Rooms::Bath,Player.Feet) || Rooms::InBath(Player.Feet)))))
        {
            Player=Before;
            Path={};
        }
        if (HasRack && ((ResidentOutside && !Outside(Father.Feet)) || (Outside(Before.Feet) && !Outside(Player.Feet))))
        {
            Soil=2;
            Brushing=Sweeping=0;
        }
    }
}
}
