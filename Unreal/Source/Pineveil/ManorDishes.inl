// Included by ManorSession.cpp so the same rules drive the controller and scene probe.
namespace Manor
{
static bool ToolSpace(int I,Point P,const Survey& Scene)
{
    // Test the whole handle on a level floor, including the door swing.
    const auto H=Storage::End(I);
    if (!Clear(P-H,P+H,false,Scene)) return false;
    for (int K=-4; K<=4; ++K)
    {
        const Point A=P+H*(K/4.f);
        if (Height(A)!=Height(P) || Entry::Swept(A)) return false;
        if (Scene.Divided) for (int J=0; J<Rooms::Count; ++J)
            if (Rooms::InTrack(J,A)) return false;
    }
    return true;
}

void DishRack::Write(float* Data) const
{
    for (const auto& B : Items)
    {
        *Data++=float(B.Place);
        *Data++=B.Feet.X;
        *Data++=B.Feet.Y;
    }
}

bool DishRack::Read(const float* Data,const Survey& Scene,int Records)
{
    if (Records!=Crockery::Count && Records!=Storage::Plan+1 && Records!=Storage::Broom && Records!=Storage::Count) return false;
    bool Hand=false;
    for (int I=0; I<Records; ++I)
    {
        auto& B=Items[I];
        const float Kind=*Data++;
        Point At{Data[0],Data[1]};
        Data+=2;
        if (Kind<0 || Kind>float(BowlPlace::Resident) || Kind!=int(Kind)) return false;
        const auto Site=BowlPlace(int(Kind));
        if (Site==BowlPlace::Resident && (!Storage::Tool(I) || Loan()>=0)) return false;
        if (Site==BowlPlace::Held && Hand) return false;
        if (Site==BowlPlace::Held) Hand=true;
        if (Site==BowlPlace::Shelf || Site==BowlPlace::Held || Site==BowlPlace::Resident)
        {
            if (At.X!=0 || At.Y!=0) return false;
        }
        else
        {
            if (Site==BowlPlace::Table)
            {
                if (I==Storage::Plan || Storage::Tool(I)) return false;
                const Point Mounted=Storage::Dining(I,Scene.Parts());
                if (Distance(At,Mounted)>.01f && Distance(At,Storage::Dining(I))>.01f) return false;
                At=Mounted;
            }
            if (!Empty(Site,At,I)) return false;
            if (Storage::Tool(I) && !ToolSpace(I,At,Scene)) return false;
            if (Site==BowlPlace::Floor && !Clear(At,At,false,Scene)) return false;
        }
        B={Site,At};
    }
    return true;
}

bool Session::Dish(int I,BowlPlace Destination,Point At)
{
    if (Destination<BowlPlace::Shelf || Destination>BowlPlace::Floor) return false;
    if (!Playing || Bath.ByPlayer || I<0 || I>=Storage::Count || Location==Place::Hand) return false;
    const auto From=Dishes.Items[I].Place;
    if (From==BowlPlace::Resident || (Storage::Tool(I) && !HasRack)) return false;
    const bool Take=Destination==BowlPlace::Held;
    if (Take ? (Holding() || !Dishes.Top(I)) : From!=BowlPlace::Held) return false;
    const auto Site=Take?From:Destination;
    if ((I==Storage::Plan || Storage::Tool(I)) && Site==BowlPlace::Table) return false;
    if (Take) At=Dishes.At(I,Map.Parts());
    else if (Site==BowlPlace::Shelf) At=Storage::Shelf(I,Map.Parts());
    else if (Site==BowlPlace::Table) At=Storage::Dining(I,Map.Parts());
    if (!Take && Site!=BowlPlace::Shelf && !Dishes.Empty(Site,At,I)) return false;
    if (Site==BowlPlace::Floor)
    {
        if (Storage::Tool(I) && !ToolSpace(I,At,Map)) return false;
        if (Entry::Swept(At) || Distance(At,Sill)<38 ||
            (Location==Place::Ground && Storage::Overlap(I,-1,At-Cup))) return false;
        if (Map.Divided) for (int J=0; J<Rooms::Count; ++J)
            if (Rooms::InTrack(J,At)) return false;
    }
    if (Outside(Player.Feet)!=Outside(At) || !Sees(At)) return false;
    // Keep the toe caps off the rim. The clicked support stays fixed even
    // if a wall makes the preferred approach impossible.
    if (Site==BowlPlace::Floor)
    {
        if (!Clear(At,At,false,Map)) return false;
        Point Near=Player.Feet-At;
        Near=Near.Length()>1 ? Near.Unit() : Player.Facing*(-1);
        if (Storage::Tool(I)) Near={-Storage::Along.Y,Storage::Along.X};
        const Point Across=Storage::Tool(I) ? Near*(-1) : Point{-Near.Y,Near.X};
        const Point Sides[]={Near,Across,Across*(-1),Near*(-1)};
        bool Reached=false;
        for (Point Side : Sides)
        {
            const Point Stop=At+Side*34;
            if (Home.Task==Occupation::Toilet && Bath.Private(Stop)) continue;
            if (!Clear(At,Stop,Passable(),Map)) continue;
            if (Path.Set(Player.Feet,Stop,Passable(),Action::Dish,Map)) { Reached=true; break; }
        }
        if (!Reached) return false;
    }
    else
    {
        const Point Stand=Site==BowlPlace::Shelf ? Storage::Stand(I,Map.Parts()) :
            Storage::Setting(I) ? Map.Parts().Dining.At(Storage::SettingStand-Original.Dining.Origin) : Map.Parts().Serve();
        if (Home.Task==Occupation::Toilet && Bath.Private(Stand)) return false;
        if (!Path.Set(Player.Feet,Stand,Passable(),Action::Dish,Map)) return false;
    }
    DishId=I;
    DishTo=Destination;
    Drop=At;
    return true;
}

void Session::FinishDish()
{
    if (DishId<0 || !Sees(Drop)) return;
    auto& Item=Dishes.Items[DishId];
    const auto Site=DishTo==BowlPlace::Held ? Item.Place : DishTo;
    if (Site==BowlPlace::Shelf && Distance(Drop,Storage::Shelf(DishId,Map.Parts()))>.01f) return;
    if (Site==BowlPlace::Table && Distance(Drop,Storage::Dining(DishId,Map.Parts()))>.01f) return;
    const float Base=Site==BowlPlace::Floor ? Height(Drop) : Site==BowlPlace::Table ? TableHeight :
        Storage::Tool(DishId) ? 96 : Dishes.ShelfHeight(DishId);
    if (CheckContact(Map,PlayerFit,Day,Home.Player.Fatigue,Player.Feet,Drop,Base+4,
        Storage::Grip(DishId))!=Access::Ready) return;
    if (DishTo==BowlPlace::Held)
    {
        if (Holding() || Item.Place==BowlPlace::Resident || !Dishes.Top(DishId)) return;
    }
    else if (Item.Place!=BowlPlace::Held) return;
    Item={DishTo,(DishTo==BowlPlace::Floor || DishTo==BowlPlace::Table)?Drop:Point{}};
    const auto Direction=Drop-Player.Feet;
    if (Direction.Length()>1) Player.Facing=Direction.Unit();
    DishId=-1;
}
}
