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
    return 1;
}
