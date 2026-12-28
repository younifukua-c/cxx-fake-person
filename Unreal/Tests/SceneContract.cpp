// Development-only ABI for the installed uncooked UE map probe. Link exactly
// the shipping rules and pose sampler, without a second implementation.
#include "ManorSession.h"
#include "ManorStride.h"
#include "ManorRooms.h"

// The freestanding check has no CRT startup or dynamic initialization.
extern "C" { int _fltused=1; }

namespace
{
Manor::Session World;
Manor::Fittings Mounted;
void CopyWalker(const Manor::Walker& Body,bool Held,float* Out)
{
    const auto Sample=Manor::Pose(Body,Held);
    Out[0]=Body.Feet.X;
    Out[1]=Body.Feet.Y;
    Out[2]=Manor::Height(Body.Feet);
    Out[3]=Body.Facing.X;
    Out[4]=Body.Facing.Y;
    Out[5]=Sample.Frame/30.f;
    Out[6]=Sample.X;
    Out[7]=Sample.Y;
    Out[8]=Sample.Yaw;
    Out[9]=Body.Travel;
}
}

extern "C" __declspec(dllexport) int SceneFields() { return Manor::Session::Fields; }

namespace
{
using Sweep=int (*)(float,float,float,float);
Sweep Check;
using GripSweep=int (*)(float,float,float,float,float);
GripSweep CheckGrip;
bool ArmClear(const void*,Manor::Point A,Manor::Point B,float Z) { return CheckGrip(A.X,A.Y,B.X,B.Y,Z)!=0; }
bool ContactFree(const void*,Manor::Point A,Manor::Point B) { return Check(A.X,A.Y,B.X,B.Y)!=0; }
}
extern "C" __declspec(dllexport) void SceneSurvey(Sweep Trace,float* Out)
{
    using namespace Manor;
    Check=Trace;
    World.Map={nullptr,ContactFree};
    World.Map.Divided=true;
    World.HasDrainBoard=true;
    Out[0]=NearChairOffset.X; Out[1]=NearChairOffset.Y; Out[2]=EastChairOffset;
    Out[3]=DrainBoard.X; Out[4]=DrainBoard.Y; Out[5]=DrainHeight;
    Out[6]=Entry::Radius; Out[7]=Entry::StepUp;
    Out[8]=KitchenStand.X; Out[9]=KitchenStand.Y;
    Out[10]=SeatDraw.X; Out[11]=SeatDraw.Y;
    Out[12]=SeatPan.X; Out[13]=SeatPan.Y;
}

extern "C" __declspec(dllexport) void SceneHand(GripSweep Trace)
{
    CheckGrip=Trace;
    World.Map.ArmClear=ArmClear;
}

extern "C" __declspec(dllexport) int SceneMount(const float* Data)
{
    Manor::Frame2* Frames[]={&Mounted.Dining,&Mounted.Chair,&Mounted.Lounge,
        &Mounted.Counter,&Mounted.Store,&Mounted.Sanitary};
    for (auto* Frame : Frames)
    {
        *Frame={{Data[0],Data[1]},{Data[2],Data[3]}};
        if (!(Frame->X.Length()>.9999f && Frame->X.Length()<1.0001f)) return 0;
        Data+=4;
    }
    World.Map.Mounted=&Mounted;
    return 1;
}

extern "C" __declspec(dllexport) int SceneClear(float X,float Y,float U,float V,int Open)
{
    return Manor::Clear({X,Y},{U,V},Open!=0,World.Map);
}

extern "C" __declspec(dllexport) int SceneNear(float X,float Y)
{
    return Manor::Entry::NearJamb({X,Y}) ? int(Manor::Entry::JambStep) : int(Manor::Entry::Radius);
}

extern "C" __declspec(dllexport) int SceneSupport(float X,float Y)
{
    const Manor::Point P{X,Y};
    return Manor::Entry::Threshold(P) ? 2 : Manor::Outside(P) ? 1 : 0;
}

extern "C" __declspec(dllexport) int SceneToilet(float X,float Front,float* Out)
{
    using namespace Manor;
    World.Bath={Washroom::Approach(X,Front),true};
    Out[0]=DiningAisle.X;
    Out[1]=DiningAisle.Y;
    Out[2]=World.Bath.Stand.X;
    Out[3]=World.Bath.Stand.Y;
    Out[4]=Washroom::Radius;
    Out[5]=Washroom::HalfHeight;
    Out[6]=Washroom::CenterHeight;
    return Washroom::Intervals;
}

extern "C" __declspec(dllexport) int SceneAnchor(int Index,float* Out)
{
    using namespace Manor;
    const auto& Layout=World.Map.Parts();
    const Point Sites[]={Hall,Layout.Serve(),Layout.Sit().Stop,Layout.Rest().Stop,HandleInside,HandleOutside,Well,Gate};
    if (Index<0 || Index>=int(sizeof(Sites)/sizeof(Sites[0]))) return 0;
    const Point P=Sites[Index];
    Out[0]=P.X;
    Out[1]=P.Y;
    Out[2]=Height(P);
    return 1;
}

extern "C" __declspec(dllexport) void SceneBasin(float X,float Front,float* Out)
{
    auto& Room=World.Bath;
    Room.Basin=Manor::Washroom::Approach(X,Front);
    Room.HasBasin=true;
    Out[0]=Room.Basin.X;
    Out[1]=Room.Basin.Y;
}

// The V3 resident is in the actual west aisle, outside the legacy offline
// footprint. Check this recording against the map that produced it.
extern "C" __declspec(dllexport) int SceneOldSlot()
{
    using namespace Manor;
    // Contract-0d0b0b1979b74d8ab94554e9201f146b/contract.bin
    constexpr float V3[]={
        3,650.804993f,691.883972f,.149351299f,-.988784254f,549.105591f,
        693.307678f,1105.54224f,-.364667535f,-.931137741f,114.333252f,
        0,0,0,0,1,655.200012f,656.409973f,1,546,.150000095f,0,
        79.8206253f,77.8035431f,11.9261999f,16.4428005f,18.8061981f,
        79.8206253f,77.8035431f,11.9222670f,16.4428005f,18.8061981f,
        9,12,0,1,0,0,0,0,0,0,0,0,0,16.2090168f,0,0,16.2090168f,0,0
    };
    static_assert(sizeof(V3)==sizeof(float)*Session::DigestFields);
    Session Copy=World;
    if (!Copy.Restore(V3,Session::DigestFields) || Copy.Location!=Place::Hand ||
        Copy.Home.Resident.HandsSoiled || Copy.Home.Player.HandsSoiled) return 0;
    float New[Session::Fields];
    Copy.Store(New);
    for (int I=1; I<Session::DigestFields; ++I) if (V3[I]!=New[I]) return 0;
    return 1;
}

extern "C" __declspec(dllexport) int SceneFurnitureSlot(float X,float Y,Sweep Changed,float* Out)
{
    using namespace Manor;
    static Sweep Furniture;
    Furniture=Changed;
    Session Old=World;
    Old.Map.FurnitureAt=[](const void*,Point P){ return Furniture(P.X,P.Y,P.X,P.Y)!=0; };
    Old.Start();
    Old.Player.Feet={X,Y};
    float Slot[Session::Fields];
    Old.Store(Slot);
    if (Old.Restore(Slot)) return 0; // Current slots must reject an impossible location.
    const bool Chest=Y>1400;
    Slot[0]=Chest?7:Distance({X,Y},Crockery::Base())<70?6:5;
    if (Chest)
    {
        Slot[Session::RoomFields]=float(BowlPlace::Floor);
        Slot[Session::RoomFields+1]=X+15;
        Slot[Session::RoomFields+2]=Y;
    }
    if (!Old.Restore(Slot,Chest?Session::CrockeryFields:Session::RoomFields)) return 0;
    if (Chest && (Old.Dishes.Items[0].Place!=BowlPlace::Floor ||
        !Clear(Old.Dishes.At(0),Old.Dishes.At(0),false,Old.Map))) return 0;
    const auto B=Old.Player.Feet;
    Out[0]=B.X; Out[1]=B.Y;
    Old.Store(Slot);
    return Old.Restore(Slot) && Distance(B,Old.Player.Feet)==0;
}

extern "C" __declspec(dllexport) void SceneDresser(int I,float* Out)
{
    using namespace Manor::Crockery;
    const auto P=Base(), V=Back().Axis(), A=Shelf(I), B=Stand(I);
    Out[0]=P.X; Out[1]=P.Y; Out[2]=V.X; Out[3]=V.Y;
    Out[4]=A.X; Out[5]=A.Y; Out[6]=Surface(I);
    Out[7]=B.X; Out[8]=B.Y;
    const auto Spot=Manor::Storage::Dining(I,World.Map.Parts());
    Out[9]=Spot.X; Out[10]=Spot.Y; Out[11]=Manor::TableHeight;
}

extern "C" __declspec(dllexport) void SceneSetting(int Index,float* Out)
{
    using namespace Manor::Storage;
    const int I=Index==0?Plate:Chopsticks;
    const auto S=Shelf(I), D=Dining(I,World.Map.Parts()), V=Manor::Crockery::Back().Axis();
    Out[0]=S.X; Out[1]=S.Y; Out[2]=SideShelfZ; Out[3]=V.X; Out[4]=V.Y;
    Out[5]=D.X; Out[6]=D.Y; Out[7]=Manor::TableHeight; const auto U=World.Map.Parts().Dining.Vector(TableAxis);
    Out[8]=U.X; Out[9]=U.Y;
}

extern "C" __declspec(dllexport) void ScenePlan(float* Out)
{
    using namespace Manor::Storage;
    const auto P=Shelf(Plan,World.Map.Parts()), S=Stand(Plan,World.Map.Parts());
    Out[0]=P.X; Out[1]=P.Y; Out[2]=PlanZ;
    Out[3]=S.X; Out[4]=S.Y;
    Out[5]=CrateShift.X; Out[6]=CrateShift.Y;
}

extern "C" __declspec(dllexport) void SceneCleaning(float* Out)
{
    using namespace Manor;
    World.HasRack=true;
    const auto& Layout=World.Map.Parts();
    const auto Rack=Storage::RackFrame(Layout);
    const Point Sites[]={Rack.Origin,Rack.X,Storage::Stand(Storage::Broom,Layout),
                         Storage::Stand(Storage::Mop,Layout),Session::MatStand,Session::Mat};
    for (const auto P : Sites) { *Out++=P.X; *Out++=P.Y; }
}

extern "C" __declspec(dllexport) int SceneWall(float X,float Y,float U,float V,int Mask)
{
    auto Map=World.Map;
    for (int I=0; I<Manor::Rooms::Count; ++I) Map.Gap[I]=float((Mask>>I)&1);
    return Manor::Rooms::Obstacle(Map,{X,Y},{U,V});
}

extern "C" __declspec(dllexport) int ScenePanel(int I,int Op,float* Out)
{
    using namespace Manor;
    if (I<0 || I>=Rooms::Count) return 0;
    const int Side=I==Rooms::Main?1:-1;
    const auto In=Rooms::Approach(I,Side), Approach=Rooms::Approach(I,-Side);
    Out[0]=In.X; Out[1]=In.Y; Out[2]=Approach.X; Out[3]=Approach.Y;
    Out[4]=World.Map.Gap[I];
    if (Op==1) return World.Slide(I);
    if (Op==2) return World.Go(In);
    if (Op==3) return World.Go(Approach);
    if (Op==4 && I!=Rooms::Bath)
    {
        const Point SideAisle=I==Rooms::Main ? Point{347,526} : Point{920,508};
        Out[0]=SideAisle.X; Out[1]=SideAisle.Y;
        return World.Go(SideAisle);
    }
    return 1;
}

extern "C" __declspec(dllexport) int SceneStep(int Op,float* Out,float* Slot)
{
    switch (Op)
    {
    case 1: World.Start(); break;
    case 2: if (!World.Take()) return 0; break;
    case 3: if (!World.Put(World.Map.Parts().Cup())) return 0; break;
    case 4: if (!World.Watch()) return 0; break;
    case 5: if (!World.Follow()) return 0; break;
    case 6: World.Store(*reinterpret_cast<float (*)[Manor::Session::Fields]>(Slot)); break;
    case 7: if (!World.Restore(*reinterpret_cast<float (*)[Manor::Session::Fields]>(Slot))) return 0; break;
    case 8: World.Step(.1f,{0,1}); break;
    case 9: World.Step(.8f); break;
    case 10: World.Step(.22f,{-1,0}); break;
    case 11: if (!World.Care()) return 0; break;
    case 12: if (!World.UseToilet()) return 0; break;
    case 13: if (!World.Put(World.Map.Parts().BasinEdge())) return 0; break;
    case 14: if (!World.UseDoor()) return 0; break;
    case 15: if (!World.Go(Manor::HandleOutside)) return 0; break;
    case 16: if (!World.Go(Manor::Hall)) return 0; break;
    case 17: if (!World.WashHands()) return 0; break;
    case 18: if (!World.Dish(24,Manor::BowlPlace::Held)) return 0; break;
    case 19: if (!World.Dish(24,Manor::BowlPlace::Table)) return 0; break;
    case 20: if (!World.Dish(24,Manor::BowlPlace::Shelf)) return 0; break;
    case 21: if (!World.Dish(24,Manor::BowlPlace::Floor,Manor::Hall)) return 0; break;
    case 22: if (!World.Dish(Manor::Storage::Plan,Manor::BowlPlace::Held)) return 0; break;
    case 23: if (!World.Dish(Manor::Storage::Plan,Manor::BowlPlace::Floor,Manor::Hall)) return 0; break;
    case 24: if (!World.Dish(Manor::Storage::Plan,Manor::BowlPlace::Shelf)) return 0; break;
    case 30: case 31: case 32: case 33:
    case 34: case 35: case 36: case 37:
    {
        const int Stack=Op-30;
        int Top=Stack;
        while (!World.Dishes.Top(Top)) Top+=Manor::Crockery::Stacks;
        if (!World.Dish(Top,Manor::BowlPlace::Held)) return 0;
        break;
    }
    case 38: if (!World.Dish(World.Dishes.Held(),Manor::BowlPlace::Shelf)) return 0; break;
    case 40: case 41:
        if (!World.Dish(Op==40?Manor::Storage::Plate:Manor::Storage::Chopsticks,Manor::BowlPlace::Held)) return 0;
        break;
    case 42: if (!World.Dish(World.Dishes.Held(),Manor::BowlPlace::Table)) return 0; break;
    case 43: if (!World.Dish(World.Dishes.Held(),Manor::BowlPlace::Floor,Manor::Hall)) return 0; break;
    case 44: case 45:
        if (!World.Dish(Op==44?Manor::Storage::Broom:Manor::Storage::Mop,Manor::BowlPlace::Held)) return 0;
        break;
    case 46: if (!World.Clean()) return 0; break;
    case 0: World.Step(.1f); break;
    default: return 0;
    }
    CopyWalker(World.Player,World.Holding(),Out);
    CopyWalker(World.Father,World.Dishes.Loan()>=0,Out+10);
    Out[20]=World.Watching;
    Out[21]=float(World.Location);
    Out[22]=World.Opening;
    Out[23]=Manor::Outside(World.Player.Feet);
    Out[24]=Manor::Outside(World.Father.Feet);
    Out[25]=float(World.Path.Intent);
    Out[26]=float(World.Day);
    Out[27]=float(World.Minute);
    Out[28]=float(World.Home.Meals);
    Out[29]=float(World.Home.Portions);
    Out[30]=float(World.Home.Drinks);
    Out[31]=float(World.Home.Work);
    Out[32]=World.Home.Helping;
    Out[33]=float(World.Home.Resident.Fatigue);
    Out[34]=float(World.Home.Resident.Bladder);
    Out[35]=float(World.Home.Player.Bladder);
    Out[36]=float(World.Bath.Elapsed);
    Out[37]=World.Bath.ByPlayer;
    Out[38]=World.Visible();
    Out[39]=World.Bath.Occupied();
    Out[40]=World.Home.Task==Manor::Occupation::Sleep;
    Out[41]=World.Home.Task==Manor::Occupation::Rest;
    Out[42]=float(World.Home.Resident.Bowel);
    Out[43]=float(World.Home.Resident.FoodLoad);
    Out[44]=float(World.Home.Resident.LiquidLoad);
    Out[45]=float(World.Bath.Duration());
    Out[46]=World.Home.Player.HandsSoiled;
    Out[47]=World.Home.Resident.HandsSoiled;
    Out[48]=World.Bath.AtSink();
    Out[49]=float(World.Dishes.Items[24].Place);
    Out[50]=float(World.Dishes.Held());
    Out[51]=Manor::Distance(World.Player.Feet,World.Dishes.At(24));
    Out[52]=float(World.Dishes.Items[Manor::Storage::Plan].Place);
    Out[53]=float(World.CanReadPlan());
    Out[54]=float(World.Dishes.Items[Manor::Storage::Plate].Place);
    Out[55]=float(World.Dishes.Items[Manor::Storage::Chopsticks].Place);
    Out[56]=float(World.Dishes.Items[Manor::Storage::Broom].Place);
    Out[57]=float(World.Dishes.Items[Manor::Storage::Mop].Place);
    Out[58]=float(World.Soil);
    Out[59]=World.Sweeping;
    Out[60]=World.Brushing;
    return 1;
}
