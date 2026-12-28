// Private implementation of the household route in ManorSession.cpp.

namespace Manor
{
namespace
{
struct Visit { Point At; float Pause; Point Look; bool Work=false; };
// Stops use the actual Dusk table aisle, window, well and entrance.
constexpr Visit Rounds[]={
    {{825,787},8,{-1,0}}, {{1026,1216},5,{0,-1}}, {Well,14,{-1,-1},true},
    {Gate,11,{1,0},true}, {{1380,1612},5,{0,1}}, {{753,1214},12,{0,-1}}
};
constexpr int Count=sizeof(Rounds)/sizeof(Rounds[0]);
static_assert(Count==Session::VisitCount);
}

bool Session::Approach(Point Target,float Dt)
{
    if (Distance(Father.Feet,Target)<.02f) return true;
    const bool Crossing=Outside(Target)!=Outside(Father.Feet);
    if (Crossing && !Passable())
    {
        const Point At=Outside(Father.Feet) ? HandleOutside : HandleInside;
        if (Distance(Father.Feet,At)<2) { Door=true; return false; }
        if (Errand.Intent==Action::None || Distance(Errand.Goal,At)>.1f)
            Errand.Set(Father.Feet,At,false,Action::Walk,Map);
        Errand.Advance(Father,false,ResidentPace*Dt,Map);
        return false;
    }
    if (Errand.Intent==Action::None || Distance(Errand.Goal,Target)>.1f)
    {
        if (!Errand.Set(Father.Feet,Target,Passable(),Action::Walk,Map)) return false;
    }
    return Errand.Advance(Father,Passable(),ResidentPace*Dt,Map);
}

void Session::Live(float Dt,bool PlayerMoved)
{
    if (Home.ServedDay!=Day) { Stop=0; Rest=0; Errand={}; }
    Home.Plan(Day,Minute,ToiletFree() && !Bath.Private(Player.Feet) &&
        (!Map.Divided || (!Rooms::InBath(Player.Feet) && !Rooms::InTrack(Rooms::Bath,Player.Feet))));
    bool Working=false,Arrived=false;
    if (HasRack && TendEntry(Dt))
    {
        Home.Advance(Dt*MinutesPerSecond,false,Sweeping>0,false,PlayerMoved);
        return;
    }
    if (Home.Task==Occupation::Toilet) VisitToilet(Dt);
    else if (Home.Task!=Occupation::Errand)
    {
        // Keep the next errand. Never finish old work from another room.
        const bool Dining=Home.Task==Occupation::Eat || Home.Task==Occupation::Drink;
        const auto Site=Dining ? Map.Parts().Sit() : Map.Parts().Rest();
        Arrived=Approach(Site.Stop,Dt) && Clear(Father.Feet,Site.Stop,Passable(),Map);
        if (Arrived) Father.Facing=Site.Look;
    }
    else if (Rest>0)
    {
        const Visit& Job=Rounds[(Stop+Count-1)%Count];
        const bool Waking=Stop==0 && Home.Trips==0;
        if (Waking || Approach(Job.At,Dt))
        {
            Rest=Max(0,Rest-Dt);
            Working=!Waking && Job.Work;
            if (!Waking) Father.Facing=Job.Look.Unit();
        }
    }
    else if (Approach(Rounds[Stop].At,Dt))
    {
        const Visit& Job=Rounds[Stop];
        Father.Facing=Job.Look.Unit();
        Rest=Job.Pause;
        Stop=(Stop+1)%Count;
        if (Stop==0) ++Home.Trips;
    }
    Home.Advance(Dt*MinutesPerSecond,Arrived,Working,Together() && !Holding(),PlayerMoved);
}
}
