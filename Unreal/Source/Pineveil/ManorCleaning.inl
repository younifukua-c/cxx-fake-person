// Shared ownership and approach use the same walkers and rack as the dishes.
namespace Manor
{
bool Session::Clean()
{
    return Playing && !Bath.ByPlayer && CanClean() &&
        Path.Set(Player.Feet,MatStand,Passable(),Action::Clean,Map);
}

void Session::Brush(float Dt)
{
    if (!CanClean() || Distance(Player.Feet,MatStand)>.1f) { Brushing=0; return; }
    Player.Facing=(Mat-Player.Feet).Unit();
    Brushing+=Dt;
    if (Brushing<StrokeTime)
    {
        Path.Intent=Action::Clean;
        return;
    }
    Brushing=0;
    --Soil;
}

bool Session::TendEntry(float Dt)
{
    // Use spare time between errands. A real meal, sleep, fatigue or a
    // bathroom trip takes priority. Put the tool back before starting it.
    const int Loan=Dishes.Loan();
    // After a meal the next round is already due. Finish an interrupted
    // wet pass before leaving again, never divert a trip already under way.
    const bool FinishPrint=Home.Task==Occupation::Errand && Stop==0 && Home.Trips>0 &&
        (Soil==1 || Loan==Storage::Mop);
    constexpr double FinishBy=1275;
    const bool Spare=(Home.Task==Occupation::Rest || FinishPrint) && !Home.Helping &&
        Home.Resident.Fatigue<45 && Minute>=540 && Minute<FinishBy && !Family::Napping(Minute);
    if (Loan<0)
    {
        if (!Spare || !Soil || Outside(Father.Feet)) return false;
        const int I=Needed();
        if (Dishes.Items[I].Place!=BowlPlace::Shelf || (Path.Intent==Action::Dish && DishId==I))
            return false;
        const Point Stand=Storage::Stand(I,Map.Parts());
        if (Distance(Player.Feet,Stand)<38 || Distance(Player.Feet,MatStand)<38) return false;
        const double Next=Minute<Family::Lunch ? Family::Lunch : Minute<Family::Nap ? Family::Nap :
            Minute<Family::Supper ? Family::Supper : FinishBy;
        const double Walk=(Distance(Father.Feet,Stand)+Distance(Stand,MatStand))/ResidentPace;
        if (Minute+(Walk+StrokeTime)*MinutesPerSecond>=Next)
        {
            // Start the midday pause a little earlier instead of starting a
            // fresh round just before the break with the floor still dirty.
            if (FinishPrint && Next==Family::Nap) Home.Task=Occupation::Rest;
            return false;
        }
        if (Approach(Stand,Dt))
        {
            const Point Grip=Storage::Shelf(I,Map.Parts());
            if (CheckContact(Map,ResidentFit,Day,Home.Resident.Fatigue,Father.Feet,Grip,100,
                Storage::Grip(I))!=Access::Ready) return false;
            Father.Facing=(Grip-Stand).Unit();
            Dishes.Items[I]={BowlPlace::Resident,{}};
            Sweeping=0;
        }
        return true;
    }
    if (!Spare || Loan!=Needed() || Distance(Player.Feet,MatStand)<38) Returning=true;
    if (Returning)
    {
        Sweeping=0;
        const Point Stand=Storage::Stand(Loan,Map.Parts());
        if (Approach(Stand,Dt))
        {
            const Point Grip=Storage::Shelf(Loan,Map.Parts());
            if (CheckContact(Map,ResidentFit,Day,Home.Resident.Fatigue,Father.Feet,Grip,100,
                Storage::Grip(Loan))!=Access::Ready) return false;
            Father.Facing=(Grip-Stand).Unit();
            Dishes.Items[Loan]={};
            Returning=false;
        }
        return true;
    }
    if (Approach(MatStand,Dt))
    {
        Father.Facing=(Mat-MatStand).Unit();
        Sweeping+=Dt;
        if (Sweeping>=StrokeTime)
        {
            --Soil;
            Returning=true;
            Sweeping=0;
        }
    }
    return true;
}
}
