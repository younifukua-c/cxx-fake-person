// Included by ManorSession.cpp. A look never opens a door.
namespace Manor
{
bool Session::Sees(Point Target) const
{
    return Rooms::Obstacle(Map,Player.Feet,Target)<0;
}

bool Session::Slide(int I)
{
    if (!Playing || !Map.Divided || Bath.ByPlayer || Outside(Player.Feet) ||
        I<0 || I>=Rooms::Count || (I==Rooms::Bath && (Bath.Occupied() ||
        Home.Task==Occupation::Toilet))) return false;
    const auto& Rail=Rooms::Runs[I];
    const int Side=Rail.Local(Player.Feet).Y>=0 ? 1 : -1;
    const Action Intent=Action(int(Action::SlideMain)+I);
    const auto At=Rooms::Approach(I,Side);
    if (Distance(Player.Feet,At)<.1f)
    {
        Path={};
        Resolve(Intent);
        return true;
    }
    return Path.Set(Player.Feet,At,Passable(),Intent,Map);
}

void Session::MovePanels(float Dt)
{
    for (int I=0; I<Rooms::Count; ++I)
    {
        auto& Width=Map.Gap[I];
        bool OpeningNow=(Panels&(1u<<I))!=0;
        if (I==Rooms::Bath && Bath.Occupied())
        {
            // Close for use and the move from WC to basin. Reopen for exit.
            OpeningNow=!Bath.InUse() && Bath.Phase!=VisitPhase::Change;
            Panels&=~(1u<<I);
        }
        if (OpeningNow) Width=Min(1,Width+2.5f*Dt);
        else if (Width>0 && !Rooms::InTrack(I,Player.Feet) && !Rooms::InTrack(I,Father.Feet))
            Width=Max(0,Width-2.5f*Dt);
    }
}

bool Session::CrossingBath(const Walker& Body) const
{
    if (Bath.InUse() || Bath.Phase==VisitPhase::Change) return Map.Gap[Rooms::Bath]==0;
    const bool Leaving=Bath.Phase==VisitPhase::Leave || Bath.Phase==VisitPhase::FromBasin;
    if (Map.Gap[Rooms::Bath]<1)
    {
        // Approach the door while the panels travel, but never step onto
        // the track before its full width is free.
        const float X=Rooms::Threshold(Rooms::Bath).X;
        return Leaving ? Body.Feet.X>X+36 : Body.Feet.X<X-36;
    }
    return Rooms::Obstacle(Map,Body.Feet,Leaving ? Bath.Junction : Bath.Fixture(),Washroom::Radius)<0;
}
}
