// Private implementation of single occupancy in ManorSession.cpp.

namespace Manor
{
bool Washroom::Valid(Point Feet) const
{
    if (!Available || !(Elapsed>=0 && Elapsed<=Duration())) return false;
    if (InUse()) return Distance(Feet,Stand)<.02f;
    if (!Occupied() || Elapsed!=0) return false;
    const Point Axis=Stand-DiningAisle, Offset=Feet-DiningAisle;
    const Point Unit=Axis.Unit();
    const float Along=Min(Axis.Length(),Max(0,Offset.X*Unit.X+Offset.Y*Unit.Y));
    return Distance(Feet,DiningAisle+Unit*Along)<.05f;
}

void Washroom::Advance(Walker& Body,Needs& Person,float Budget,double Minutes)
{
    if (InUse())
    {
        if ((Elapsed+=Minutes)<Duration()) return;
        Person.Bladder=0;
        if (Phase==VisitPhase::Extended) Person.Bowel=0;
        Elapsed=0;
        Phase=VisitPhase::Leave;
        return;
    }
    const bool Entering=Phase==VisitPhase::Enter;
    const Point Goal=Entering ? Stand : DiningAisle;
    const Point Remaining=Goal-Body.Feet;
    Body.Move(Remaining.Length()<=Budget ? Remaining : Remaining.Unit()*Budget);
    if (Distance(Body.Feet,Goal)>.01f) return;
    if (Entering)
    {
        Phase=Person.LongVisit() ? VisitPhase::Extended : VisitPhase::Using;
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
    return Bath.Available && !Bath.Occupied() && Home.Task!=Occupation::Toilet && Path.Intent!=Action::Toilet;
}

bool Session::UseToilet()
{
    if (!Playing || !ToiletFree() || Location==Place::Hand || Outside(Player.Feet)) return false;
    return Path.Set(Player.Feet,DiningAisle,Passable(),Action::Toilet,Map);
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
    Bath.Advance(Father,Home.Resident,ResidentPace*Dt,Dt*MinutesPerSecond);
    if (!Bath.Occupied()) Home.Task=Occupation::Errand;
}
}
