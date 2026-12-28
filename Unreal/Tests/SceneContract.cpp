// Development-only ABI for the installed uncooked UE map probe. Link exactly
// the shipping rules and pose sampler, without a second implementation.
#include "ManorSession.h"
#include "ManorStride.h"

// The freestanding check has no CRT startup or dynamic initialization.
extern "C" { int _fltused=1; }

namespace
{
Manor::Session World;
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
bool ContactFree(const void*,Manor::Point A,Manor::Point B) { return Check(A.X,A.Y,B.X,B.Y)!=0; }
}
extern "C" __declspec(dllexport) void SceneSurvey(Sweep Trace,float* Out)
{
    using namespace Manor;
    Check=Trace;
    World.Map={nullptr,ContactFree};
    World.HasDrainBoard=true;
    Out[0]=NearChairOffset.X; Out[1]=NearChairOffset.Y; Out[2]=EastChairOffset;
    Out[3]=DrainBoard.X; Out[4]=DrainBoard.Y; Out[5]=DrainHeight;
    Out[6]=Entry::Radius; Out[7]=Entry::StepUp;
    Out[8]=KitchenStand.X; Out[9]=KitchenStand.Y;
}

extern "C" __declspec(dllexport) int SceneClear(float X,float Y,float U,float V,int Open)
{
    return Manor::Clear({X,Y},{U,V},Open!=0,World.Map);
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
    constexpr Point Sites[]={Hall,TableStand,MealSeat,SofaSide,HandleInside,HandleOutside,Well,Gate};
    if (Index<0 || Index>=int(sizeof(Sites)/sizeof(Sites[0]))) return 0;
    const Point P=Sites[Index];
    Out[0]=P.X;
    Out[1]=P.Y;
    Out[2]=Height(P);
    return 1;
}

extern "C" __declspec(dllexport) int SceneStep(int Op,float* Out,float* Slot)
{
    switch (Op)
    {
    case 1: World.Start(); break;
    case 2: if (!World.Take()) return 0; break;
    case 3: if (!World.Put(Manor::Table)) return 0; break;
    case 4: if (!World.Watch()) return 0; break;
    case 5: if (!World.Follow()) return 0; break;
    case 6: World.Store(*reinterpret_cast<float (*)[Manor::Session::Fields]>(Slot)); break;
    case 7: if (!World.Restore(*reinterpret_cast<float (*)[Manor::Session::Fields]>(Slot))) return 0; break;
    case 8: World.Step(.1f,{0,1}); break;
    case 9: World.Step(.8f); break;
    case 10: World.Step(.22f,{-1,0}); break;
    case 11: if (!World.Care()) return 0; break;
    case 12: if (!World.UseToilet()) return 0; break;
    case 13: if (!World.Put(Manor::DrainBoard)) return 0; break;
    case 14: if (!World.UseDoor()) return 0; break;
    case 15: if (!World.Go(Manor::HandleOutside)) return 0; break;
    case 16: if (!World.Go(Manor::Hall)) return 0; break;
    case 0: World.Step(.1f); break;
    default: return 0;
    }
    CopyWalker(World.Player,World.Location==Manor::Place::Hand,Out);
    CopyWalker(World.Father,false,Out+10);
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
    return 1;
}
