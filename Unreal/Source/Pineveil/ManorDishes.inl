// Included by ManorSession.cpp so the same rules drive the controller and scene probe.
namespace Manor
{
void DishRack::Write(float* Data) const
{
    for (const auto& B : Items)
    {
        *Data++=float(B.Place);
        *Data++=B.Feet.X;
        *Data++=B.Feet.Y;
    }
}

bool DishRack::Read(const float* Data,const Survey& Scene)
{
    bool Hand=false;
    for (auto& B : Items)
    {
        const float Kind=*Data++;
        const Point At{Data[0],Data[1]};
        Data+=2;
        if (Kind<0 || Kind!=int(Kind) || Kind>float(BowlPlace::Floor)) return false;
        const auto Site=BowlPlace(int(Kind));
        if (Site==BowlPlace::Held && Hand) return false;
        if (Site==BowlPlace::Held) Hand=true;
        if (Site==BowlPlace::Shelf || Site==BowlPlace::Held)
        {
            if (At.X!=0 || At.Y!=0) return false;
        }
        else
        {
            if (!Empty(Site,At)) return false;
            if (Site==BowlPlace::Table && Distance(At,Crockery::TableSpot)>.01f) return false;
            if (Site==BowlPlace::Floor && !Clear(At,At,false,Scene)) return false;
        }
        B={Site,At};
    }
    return true;
}

bool Session::Dish(int I,BowlPlace Destination,Point At)
{
    if (Destination<BowlPlace::Shelf || Destination>BowlPlace::Floor) return false;
    if (!Playing || Bath.ByPlayer || I<0 || I>=Crockery::Count || Location==Place::Hand) return false;
    const auto From=Dishes.Items[I].Place;
    const bool Take=Destination==BowlPlace::Held;
    if (Take ? (Holding() || !Dishes.Top(I)) : From!=BowlPlace::Held) return false;
    const auto Site=Take?From:Destination;
    if (Take) At=Dishes.At(I);
    else if (Site==BowlPlace::Shelf) At=Crockery::Shelf(I);
    else if (Site==BowlPlace::Table) At=Crockery::TableSpot;
    if (!Take && Site!=BowlPlace::Shelf && !Dishes.Empty(Site,At)) return false;
    if (Site==BowlPlace::Floor)
    {
        if (Entry::Swept(At) || Distance(At,Sill)<38 ||
            (Location==Place::Ground && Distance(At,Cup)<18)) return false;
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
        const Point Across{-Near.Y,Near.X};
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
        const Point Stand=Site==BowlPlace::Shelf ? Crockery::Stand(I) : TableStand;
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
    if (DishId<0 || Distance(Player.Feet,Drop)>72 || !Sees(Drop)) return;
    auto& Item=Dishes.Items[DishId];
    if (DishTo==BowlPlace::Held)
    {
        if (Holding() || !Dishes.Top(DishId)) return;
    }
    else if (Item.Place!=BowlPlace::Held) return;
    Item={DishTo,(DishTo==BowlPlace::Floor || DishTo==BowlPlace::Table)?Drop:Point{}};
    const auto Direction=Drop-Player.Feet;
    if (Direction.Length()>1) Player.Facing=Direction.Unit();
    DishId=-1;
}
}
