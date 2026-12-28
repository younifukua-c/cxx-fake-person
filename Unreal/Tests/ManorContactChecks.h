// Exercise the shared rules with changed component transforms. No UE renderer.
static int FittedChecks()
{
    const int After33Years=1+33*365;
    // An extra jar and a portable lantern use only contact properties.
    constexpr GripSpec Jar{.55f,.45f,16,5.2f}, Lantern{1.5f,.35f,22,2.6f,true};
    VERIFY(AdultFit.Test(Jar,68,1,0)==Access::Ready);
    VERIFY(SecondFit.Test(Jar,68,1,0)==Access::OutOfReach);
    VERIFY(AdultFit.Test(Jar,68,After33Years,0)==Access::OutOfReach);
    VERIFY(AdultFit.Test(Lantern,45,1,0)==Access::Ready);
    VERIFY(AdultFit.Test(Lantern,45,After33Years,0)==Access::NoGrip);
    VERIFY(AdultFit.Test(Lantern,45,1,90)==Access::NoGrip);
    auto Wet=Jar;
    Wet.Friction=.02f;
    VERIFY(AdultFit.Test(Wet,43,1,0)==Access::NoGrip);
    Wet=Jar;
    Wet.Opening=6.2f;
    VERIFY(SecondFit.Test(Wet,30,1,0)==Access::TooWide);
    VERIFY(AdultFit.Test(Wet,30,1,0)==Access::Ready);

    VERIFY(CheckContact({},AdultFit,1,0,Hall,Hall+Point{30,0},190,Jar)==Access::Ready);
    VERIFY(CheckContact({},SecondFit,1,0,Hall,Hall+Point{30,0},190,Jar)==Access::OutOfReach);
    VERIFY(CheckContact({},AdultFit,1,0,Hall,Hall,220,Jar)==Access::OutOfReach);
    VERIFY(CheckContact({},AdultFit,1,0,Hall,Hall,-20,Jar)==Access::OutOfReach);

    float Data[Session::Fields];
    Session Initial;
    Initial.Start();
    Initial.Store(Data);
    VERIFY(Data[0]==10);
    const Point Axes[]={{0,1},{-.8f,.6f},{-1,0}};
    const int Items[]={Storage::Plate,Storage::Chopsticks,Storage::Broom,Storage::Mop};
    for (Point Axis : Axes)
    {
        const Frame2 Block{{805,878},Axis};
        auto Shift=[&](Frame2 Part,Point Origin)
        {
            return Block.Child(Part.Origin-Origin,Part.X);
        };
        Fittings Parts;
        Parts.Dining=Shift(Original.Dining,Original.Dining.Origin);
        Parts.Chair=Shift(Original.Chair,Original.Dining.Origin);
        Parts.Counter=Shift(Original.Counter,DrainBoard);
        Parts.Store=Shift(Original.Store,Storage::Rack());
        Parts.Lounge=Shift(Original.Lounge,Original.Lounge.Origin);
        Session S;
        S.Map.Mounted=&Parts;
        S.Map.Trace=[](const void*,Point,Point){return true;};
        S.HasRack=S.HasDrainBoard=true;
        VERIFY(S.Restore(Data));
        VERIFY(Distance(S.Cup,Block.At(Table-Original.Dining.Origin))<.01f);
        VERIFY(S.Take());
        VERIFY(Distance(S.Path.Goal,Block.At(TableStand-Original.Dining.Origin))<.001f);
        VERIFY(Arrive(S) && S.Location==Place::Hand);
        // Arrival tolerance matches Route::Advance (0.2 mm).
        VERIFY(Distance(S.Player.Feet,Block.At(TableStand-Original.Dining.Origin))<.02f);
        VERIFY(S.Put(Parts.BasinEdge()));
        VERIFY(Distance(S.Path.Goal,Block.At(KitchenStand-DrainBoard))<.001f);
        VERIFY(Arrive(S) && S.Location==Place::Kitchen);
        VERIFY(Distance(S.Player.Feet,Block.At(KitchenStand-DrainBoard))<.02f);
        VERIFY(S.Take() && Arrive(S) && S.Put(Parts.Cup()) && Arrive(S));
        for (int I : Items)
        {
            VERIFY(S.Dish(I,BowlPlace::Held) && Arrive(S) && S.Dishes.Held()==I);
            const auto Site=Storage::Tool(I) ? BowlPlace::Shelf : BowlPlace::Table;
            VERIFY(S.Dish(I,Site) && Arrive(S) && !S.Holding());
            const Point Relative=Storage::Tool(I) ? Storage::Shelf(I)-Storage::Rack() :
                Storage::Dining(I)-Original.Dining.Origin;
            VERIFY(Distance(S.Dishes.At(I,Parts),Block.At(Relative))<.01f);
        }
        float Copy[Session::Fields];
        S.Store(Copy);
        S.Start();
        VERIFY(S.Restore(Copy) && S.Map.Mounted==&Parts);
        VERIFY(Distance(S.Dishes.At(Storage::Plate,Parts),Storage::Dining(Storage::Plate,Parts))<.01f);
        S.Start();
        S.Minute=720;
        Tick(S,480);
        VERIFY(Distance(S.Father.Feet,Block.At(MealSeat-Original.Dining.Origin))<.1f);
        VERIFY(Distance(S.Father.Facing,Block.Vector(SeatForward))<.01f);
        S.Start();
        S.Minute=1330;
        Tick(S,480);
        VERIFY(Distance(S.Father.Feet,Block.At(SofaSide-Original.Lounge.Origin))<.1f);
        VERIFY(Distance(S.Father.Facing,Block.Vector({0,-1}))<.01f);
        S.Start();
        VERIFY(S.Take() && Arrive(S) && S.Location==Place::Hand);
        VERIFY(S.Put(Parts.BasinEdge()));
        const Frame2 Before=Parts.Counter;
        Parts.Counter.Origin=Before.Origin+Axis*25;
        VERIFY(Arrive(S) && S.Location==Place::Hand);
        Parts.Counter=Before;
        S.Start();
        S.Map.ArmClear=[](const void*,Point,Point,float){return false;};
        VERIFY(S.Take() && Arrive(S) && S.Location==Place::Tabletop);
        VERIFY(S.Dish(Storage::Broom,BowlPlace::Held) && Arrive(S) && !S.Holding());
        VERIFY(CheckContact(S.Map,AdultFit,1,0,S.Player.Feet,S.Player.Feet+Axis*35,88,Jar)==Access::Blocked);
        S.Map.ArmClear=nullptr;
        S.Map.Trace=[](const void*,Point,Point){return false;};
        VERIFY(!S.Take() && !S.Holding());
    }
    return 0;
}
