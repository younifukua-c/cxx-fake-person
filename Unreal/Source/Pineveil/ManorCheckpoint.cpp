#include "ManorSession.h"
#include "ManorRooms.h"

namespace Manor
{
// The first 22 fields keep v1 offsets. Rebuild paths on load, never replay an
// interrupted input. The previous anchor remains valid while the cup is held.
void Session::Store(float (&Data)[Fields]) const
{
    // A double just below the next minute can round to 1 in a float.
    // Keep it in the original minute, including the last minute of a day.
    constexpr float LastFraction=0x1.fffffep-1f;
    const float Fraction=Min(float(Minute-int(Minute)),LastFraction);
    const float Snapshot[]={
        Version,Player.Feet.X,Player.Feet.Y,Player.Facing.X,Player.Facing.Y,Player.Travel,
        Father.Feet.X,Father.Feet.Y,Father.Facing.X,Father.Facing.Y,Father.Travel,
        float(Stop),Rest,Door?1.f:0.f,Opening,float(Location),Cup.X,Cup.Y,
        float(Day),float(int(Minute)),Fraction,Bath.ByPlayer?1.f:0.f
    };
    static_assert(sizeof(Snapshot)==LegacyFields*sizeof(float));
    for (int I=0; I<LegacyFields; ++I) Data[I]=Snapshot[I];
    Home.Store(Data+LegacyFields);
    Data[FamilyFields]=float(Bath.Phase);
    Data[FamilyFields+1]=float(Bath.Elapsed);
    Home.Resident.StoreDigestion(Data+FamilyFields+2);
    Home.Player.StoreDigestion(Data+FamilyFields+2+Needs::DigestionFields);
    Data[DigestFields]=Home.Resident.HandsSoiled ? 1.f : 0.f;
    Data[DigestFields+1]=Home.Player.HandsSoiled ? 1.f : 0.f;
    Data[HygieneFields]=float(Panels);
    Data[RoomFields-1]=Bath.OnSite?1.f:0.f;
    Dishes.Write(Data+RoomFields);
    Data[TaskFields]=float(Soil);
    Data[TaskFields+1]=Sweeping;
    Data[TaskFields+2]=Returning ? 1.f : 0.f;
    for (int I=0; I<3; ++I) Data[HygieneFields+1+I]=Map.Gap[I];
}

bool Session::Restore(const float* Data,int Count)
{
    if (!Data || (Count!=LegacyFields && Count!=FamilyFields && Count!=DigestFields && Count!=HygieneFields &&
                  Count!=RoomFields && Count!=CrockeryFields && Count!=PlanFields && Count!=SettingFields && Count!=Fields)) return false;
    for (int I=0; I<Count; ++I) if (!(Data[I]>=-100000000 && Data[I]<=100000000)) return false;
    const int Expected=Count==LegacyFields?1:Count==FamilyFields?2:Count==DigestFields?3:Count==HygieneFields?4:
                       Count==RoomFields?6:Count==CrockeryFields?7:Count==PlanFields?8:Count==SettingFields?9:Version;
    if (Data[0]!=Expected && !(Count==RoomFields && Data[0]==5)) return false;
    if (Data[21]!=0 && (Count<DigestFields || Data[21]!=1)) return false;
    if (Data[11]!=int(Data[11]) || Data[11]<0 || Data[11]>=VisitCount ||
        Data[12]<0 || Data[12]>14 || (Data[13]!=0 && Data[13]!=1) || Data[14]<0 || Data[14]>1 ||
        Data[15]!=int(Data[15]) || Data[15]<0 || Data[15]>float(Place::Kitchen) || Data[18]<1 || Data[18]!=int(Data[18]) ||
        Data[19]<0 || Data[19]>=1440 || Data[19]!=int(Data[19]) || Data[20]<0 || Data[20]>=1) return false;
    Session Loaded;
    Loaded.Map=Map;
    Loaded.PlayerFit=PlayerFit;
    Loaded.ResidentFit=ResidentFit;
    Loaded.HasDrainBoard=HasDrainBoard;
    Loaded.HasRack=HasRack;
    Loaded.Bath=Bath;
    Loaded.Start();
    Loaded.Player={{Data[1],Data[2]},{Data[3],Data[4]},Data[5]};
    Loaded.Father={{Data[6],Data[7]},{Data[8],Data[9]},Data[10]};
    Loaded.Stop=int(Data[11]);
    Loaded.Rest=Data[12];
    Loaded.Door=Data[13]!=0;
    Loaded.Opening=Data[14];
    Loaded.Map.Swinging=Loaded.Opening>0 && Loaded.Opening<1;
    Loaded.Location=Place(unsigned(Data[15]));
    Loaded.Cup={Data[16],Data[17]};
    Loaded.Day=int(Data[18]);
    Loaded.Minute=double(Data[19])+Data[20];
    if (Count==LegacyFields) Loaded.Home.ServedDay=Loaded.Day;
    else if (!Loaded.Home.Read(Data+LegacyFields,Loaded.Day)) return false;
    auto& Room=Loaded.Bath;
    const bool ResidentTrip=Loaded.Home.Task==Occupation::Toilet;
    if (ResidentTrip && (Count<DigestFields || !Room.Available || Loaded.Home.Helping)) return false;
    if (Count>=RoomFields)
    {
        if (Data[RoomFields-1]!=0 && Data[RoomFields-1]!=1) return false;
        Room.OnSite=Data[RoomFields-1]!=0;
        const float Flags=Data[HygieneFields];
        if (Flags!=int(Flags) || Flags<0 || Flags>7) return false;
        Loaded.Panels=unsigned(Flags);
        for (int I=0; I<3; ++I)
        {
            const float Gap=Data[HygieneFields+1+I];
            if (Gap<0 || Gap>1) return false;
            Loaded.Map.Gap[I]=Gap;
        }
    }
    if (Count>=HygieneFields)
    {
        for (int I=DigestFields; I<HygieneFields; ++I)
            if (Data[I]!=0 && Data[I]!=1) return false;
        Loaded.Home.Resident.HandsSoiled=Data[DigestFields]!=0;
        Loaded.Home.Player.HandsSoiled=Data[DigestFields+1]!=0;
    }
    if (Count>=DigestFields)
    {
        if (!Loaded.Home.Resident.ReadDigestion(Data+FamilyFields+2) ||
            !Loaded.Home.Player.ReadDigestion(Data+FamilyFields+2+Needs::DigestionFields)) return false;
        const float Phase=Data[FamilyFields];
        const auto Last=Count==DigestFields ? VisitPhase::Leave : VisitPhase::Change;
        if (Phase!=int(Phase) || Phase<0 || Phase>int(Last)) return false;
        Room.Phase=VisitPhase(int(Phase));
        Room.ByPlayer=Data[21]!=0;
        if (Room.OnSite && (!Room.ByPlayer || !Room.InUse() || !Loaded.Map.Divided)) return false;
        Room.Elapsed=Data[FamilyFields+1];
        if (!Room.Occupied() && (Room.ByPlayer || Room.Elapsed!=0)) return false;
        if (Room.Occupied() && (Room.ByPlayer==ResidentTrip || Loaded.Home.Helping ||
            (Room.ByPlayer && Loaded.Location==Place::Hand))) return false;
    }
    // Only migrate an older position actually covered by changed furniture.
    // Search on the same side of the partition. Never replay entry, a meal
    // or a hand action, and leave the current session untouched on failure.
    const float* RackData=Count>=CrockeryFields ? Data+RoomFields : nullptr;
    float OldRack[DishRack::Fields];
    if (Data[0]<Version && Loaded.Map.FurnitureAt)
    {
        const auto& Scene=Loaded.Map;
        auto Fit=[&](Point& At,Point Other,bool Body)
        {
            if (Clear(At,At,Loaded.Passable(),Scene) || !Scene.FurnitureAt(Scene.Owner,At)) return;
            constexpr Point Rays[]={{0,1},{1,0},{-1,0},{0,-1},{1,1},{1,-1},{-1,1},{-1,-1}};
            for (float Step=4; Step<=88; Step+=4)
                for (Point Ray : Rays)
                {
                    const Point B=At+Ray.Unit()*Step;
                    if (Outside(B) || Rooms::Obstacle(Scene,At,B)>=0) continue;
                    if (Body && Distance(Other,B)<Entry::Radius*2) continue;
                    if (Clear(B,B,Loaded.Passable(),Scene)) { At=B; return; }
                }
        };
        if (!Room.ByPlayer) Fit(Loaded.Player.Feet,Loaded.Father.Feet,true);
        if (!ResidentTrip) Fit(Loaded.Father.Feet,Loaded.Player.Feet,true);
        if (Loaded.Location==Place::Ground) Fit(Loaded.Cup,{},false);
        if (Count>=CrockeryFields)
        {
            // Preserve the old records. A blocked floor item moves only
            // when the re-positioned furniture actually covers its centre.
            for (int I=0; I<Count-RoomFields; I+=3)
            {
                Point P{RackData[I+1],RackData[I+2]};
                if (RackData[I]==float(BowlPlace::Floor)) Fit(P,{},false);
                OldRack[I]=RackData[I];
                OldRack[I+1]=P.X;
                OldRack[I+2]=P.Y;
            }
            RackData=OldRack;
        }
    }
    auto Valid=[&](const Walker& Who,bool UsingRoom)
    {
        if (Who.Travel<0 || Who.Facing.Length()<.99f || Who.Facing.Length()>1.01f) return false;
        return UsingRoom ? Room.Valid(Who.Feet) : Clear(Who.Feet,Who.Feet,Loaded.Passable(),Loaded.Map);
    };
    if (!Valid(Loaded.Player,Room.ByPlayer) || !Valid(Loaded.Father,Room.Occupied() && !Room.ByPlayer)) return false;
    // v10 recorded coordinates. Translate only a confirmed old support,
    // never a loose drop, into the currently installed component frame.
    if (Loaded.Location==Place::Tabletop && Distance(Loaded.Cup,Table)<=.01f)
        Loaded.Cup=Map.Parts().Cup();
    if (Loaded.Location==Place::Kitchen && Distance(Loaded.Cup,DrainBoard)<.1f)
        Loaded.Cup=Map.Parts().BasinEdge();
    const bool AtTable=Distance(Loaded.Cup,Map.Parts().Cup())<=.01f;
    if (Loaded.Location==Place::Tabletop && !AtTable) return false;
    const bool Kitchen=Distance(Loaded.Cup,Map.Parts().BasinEdge())<.1f;
    if (Loaded.Location==Place::Kitchen && (!HasDrainBoard || !Kitchen || Count<DigestFields)) return false;
    if (Loaded.Location==Place::Ground && (AtTable || Kitchen)) return false;
    if (!AtTable && !Kitchen && !Clear(Loaded.Cup,Loaded.Cup,false,Loaded.Map)) return false;
    if (Count>=CrockeryFields)
    {
        if (!Loaded.Dishes.Read(RackData,Loaded.Map,((Count==Fields?TaskFields:Count)-RoomFields)/3)) return false;
        if (Loaded.Dishes.Held()>=0 && (Room.ByPlayer || Loaded.Location==Place::Hand)) return false;
        if (Loaded.Location==Place::Ground && !Loaded.Dishes.Empty(BowlPlace::Floor,Loaded.Cup)) return false;
    }
    if (Count==Fields)
    {
        const float Dirt=Data[TaskFields], Time=Data[TaskFields+1], Back=Data[TaskFields+2];
        if (Dirt!=int(Dirt) || Dirt<0 || Dirt>2 || Time<0 || Time>=StrokeTime || (Back!=0 && Back!=1)) return false;
        Loaded.Soil=int(Dirt);
        Loaded.Sweeping=Time;
        Loaded.Returning=Back==1;
        const int Loan=Loaded.Dishes.Loan();
        if ((Loan>=0 && (!HasRack || (Room.Occupied() && !Room.ByPlayer))) || (Back && Loan<0)) return false;
        if (Time>0 && (Back || Loan<0 || Loan!=Loaded.Needed() || Distance(Loaded.Father.Feet,MatStand)>.1f)) return false;
        if (!HasRack && (Loaded.Soil || Storage::Tool(Loaded.Dishes.Held()))) return false;
    }
    *this=Loaded;
    return true;
}
}
