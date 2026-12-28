// Private implementation of single occupancy in ManorSession.cpp.

namespace Manor
{
bool Washroom::Private(Point P) const
{
    const float Buffer=2*Radius+12;
    return Available && (Distance(P,Stand)<Buffer || (HasBasin && Distance(P,Basin)<Buffer));
}

void Washroom::BeginPlayer(Walker& Player,bool Wash,bool HasRooms,bool Long)
{
    ByPlayer=true;
    OnSite=HasRooms && Rooms::InBath(Player.Feet);
    if (!OnSite) Phase=Wash ? VisitPhase::ToBasin : VisitPhase::Enter;
    else
    {
        Phase=Wash ? VisitPhase::Rinse : Long ? VisitPhase::Extended : VisitPhase::Using;
        Player.Facing={0,-1};
    }
}

void Washroom::Interrupt()
{
    if (OnSite)
    {
        ByPlayer=OnSite=false;
        Phase=VisitPhase::Idle;
        Elapsed=0;
        return;
    }
    Phase=AtSink() ? VisitPhase::FromBasin : VisitPhase::Leave;
    Elapsed=0;
}

bool Washroom::Valid(Point Feet) const
{
    if (!Available || !(Elapsed>=0 && Elapsed<=Duration())) return false;
    if (AtSink() && (!HasBasin || (ByPlayer && Phase==VisitPhase::Change))) return false;
    if (InUse()) return Distance(Feet,Fixture())<.02f;
    if (!Occupied() || Elapsed!=0) return false;
    const Point Origin=Phase==VisitPhase::Change ? Stand : DiningAisle;
    const Point Axis=Fixture()-Origin, Offset=Feet-Origin;
    const Point Unit=Axis.Unit();
    const float Along=Min(Axis.Length(),Max(0,Offset.X*Unit.X+Offset.Y*Unit.Y));
    return Distance(Feet,Origin+Unit*Along)<.05f;
}

void Washroom::Advance(Walker& Body,Needs& Person,float Budget,double Minutes)
{
    if (InUse())
    {
        if ((Elapsed+=Minutes)<Duration()) return;
        if (Phase==VisitPhase::Rinse)
        {
            Person.HandsSoiled=false;
            Phase=VisitPhase::FromBasin;
        }
        else
        {
            Person.Bladder=0;
            if (Phase==VisitPhase::Extended) Person.Bowel=0;
            Person.HandsSoiled=true;
            Phase=!ByPlayer && HasBasin ? VisitPhase::Change : VisitPhase::Leave;
        }
        Elapsed=0;
        if (OnSite) Interrupt();
        return;
    }
    const bool Entering=Phase==VisitPhase::Enter || Phase==VisitPhase::ToBasin || Phase==VisitPhase::Change;
    const Point Goal=Entering ? Fixture() : DiningAisle;
    const Point Remaining=Goal-Body.Feet;
    Body.Move(Remaining.Length()<=Budget ? Remaining : Remaining.Unit()*Budget);
    if (Distance(Body.Feet,Goal)>.01f) return;
    if (Entering)
    {
        Phase=AtSink() ? VisitPhase::Rinse : Person.LongVisit() ? VisitPhase::Extended : VisitPhase::Using;
        Body.Facing={0,-1};
    }
    else
    {
        Phase=VisitPhase::Idle;
        ByPlayer=false;
    }
}

bool Session::ToiletFree() const
{
    return Bath.Available && !Bath.Occupied() && Home.Task!=Occupation::Toilet &&
        Path.Intent!=Action::Toilet && Path.Intent!=Action::Wash;
}

bool Session::WashHands()
{
    if (!Playing || !Bath.HasBasin || !ToiletFree() || Location==Place::Hand || Outside(Player.Feet)) return false;
    const bool Inside=Map.Divided && Rooms::InBath(Player.Feet);
    return Path.Set(Player.Feet,Inside?Bath.Basin:DiningAisle,Passable(),Action::Wash,Map);
}

bool Session::UseToilet()
{
    if (!Playing || !ToiletFree() || Location==Place::Hand || Outside(Player.Feet)) return false;
    const bool Inside=Map.Divided && Rooms::InBath(Player.Feet);
    return Path.Set(Player.Feet,Inside?Bath.Stand:DiningAisle,Passable(),Action::Toilet,Map);
}

void Session::VisitToilet(float Dt)
{
    if (!Bath.Occupied())
    {
        if (Approach(DiningAisle,Dt))
        {
            Errand={};
            Bath.Phase=VisitPhase::Enter;
        }
        return;
    }
    if (Map.Divided && !CrossingBath(Father)) return;
    Bath.Advance(Father,Home.Resident,ResidentPace*Dt,Dt*MinutesPerSecond);
    if (!Bath.Occupied()) Home.Task=Occupation::Errand;
}
}
