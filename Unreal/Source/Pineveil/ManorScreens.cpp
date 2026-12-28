#include "PineveilPlay.h"
#include "ManorRooms.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/StaticMesh.h"
#include "Engine/World.h"
#include "Materials/MaterialInterface.h"
#include "ManorDecor.h"

namespace
{
using namespace Manor;
constexpr int LeafStart=Rooms::Total;
constexpr float Wainscot=74;
FVector Position(Point P,double Z=0) { return FVector(P.X,P.Y,Z); }
Point LeafCentre(int I,int Side,float Gap)
{
    return Rooms::Runs[I].At(Rooms::Runs[I].Middle()+Side*(Rooms::HalfGap*.5f+Gap*Rooms::Travel));
}
}

bool APineveilController::BuildScreens(AActor* LowRail)
{
    using namespace Manor;
    auto* Panel=LoadObject<UStaticMesh>(nullptr,TEXT("/Engine/BasicShapes/Cube.Cube"));
    auto* Oak=ManorDecor::Master(TEXT("Wood_11"));
    auto* Trim=ManorDecor::Master(TEXT("Wood_302"));
    if (!Panel || !Trim || !Oak || !LowRail) return false;
    // The existing Landing mesh is a continuous 90 cm rail. Replace its
    // run, not the floor or the kitchen, when fitting the doorway.
    for (int N=0; N<LeafStart+2*Rooms::Count; ++N)
    {
        const bool Leaf=N>=LeafStart;
        const int I=Leaf ? (N-LeafStart)/2 : N;
        const auto& W=Rooms::Runs[I];
        AActor* Frame=GetWorld()->SpawnActor<AActor>();
        if (!Frame) return false;
        Screens.Add(Frame);
        auto* Origin=NewObject<USceneComponent>(Frame);
        Frame->SetRootComponent(Origin);
        Origin->RegisterComponent();
        Frame->SetActorLocationAndRotation(Position(W.A),Position(W.Axis()).Rotation());
        auto Piece=[&](float X,float Y,float Z,float Width,float Depth,float Tall,
                       UMaterialInterface* Finish,bool Solid=false)
        {
            auto* Part=NewObject<UStaticMeshComponent>(Frame);
            Part->SetupAttachment(Origin);
            Part->SetStaticMesh(Panel);
            Part->SetMaterial(0,Finish);
            Part->SetRelativeLocation(FVector(X,Y,Z));
            Part->SetRelativeScale3D(FVector(Width,Depth,Tall)*.01);
            // The camera section affects only drawing. Walks use the same
            // rail intervals as the native physics and camera blockers.
            Part->SetCollisionEnabled(Solid?ECollisionEnabled::QueryOnly:ECollisionEnabled::NoCollision);
            Part->SetCollisionResponseToAllChannels(ECR_Ignore);
            Part->SetCollisionResponseToChannel(ECC_Pawn,ECR_Block);
            Part->SetCollisionResponseToChannel(ECC_Camera,ECR_Block);
            if (Z>Wainscot) Part->ComponentTags.Add(TEXT("CutUpper"));
            Part->RegisterComponent();
        };
        if (Leaf)
        {
            const int Side=(N-LeafStart)%2?1:-1;
            const float Span=Rooms::HalfGap;
            Piece(0,0,Wainscot/2,Span,4,Wainscot,Oak,true);
            Piece(0,0,136,Span,4,124,Oak,true);
            for (int Face : {-1,1})
            {
                for (float H : {8.f,68.f,188.f}) Piece(0,Face*2.3f,H,Span,1,5,Trim);
                for (int End : {-1,1})
                {
                    Piece(End*(Span/2-2),Face*2.3f,37,4,1,74,Trim);
                    Piece(End*(Span/2-2),Face*2.3f,136,4,1,124,Trim);
                }
                Piece(-Side*(Span/2-5),Face*3,Rooms::Grip,3,1,17,Trim);
            }
            Frame->SetActorLocation(Position(LeafCentre(I,Side,0)));
            continue;
        }
        auto Bay=[&](float Left,float Right,bool Pocket)
        {
            const float Width=Right-Left,X=(Right+Left)*.5f;
            // Twin skins leave a real cavity for the sliding leaves.
            for (int Face : {-1,1})
            {
                const float D=Pocket ? 2.f : Rooms::HalfWall;
                const float Y=Face*(Rooms::HalfWall-D/2);
                Piece(X,Y,Wainscot/2,Width,D,Wainscot,Oak,true);
                Piece(X,Y,139,Width,D,130,Oak,true);
                for (float Z : {5.f,71.f,199.f}) Piece(X,Face*6.5f,Z,Width,1.5f,6,Trim);
                for (float U : {Left+2,Right-2})
                {
                    Piece(U,Face*6.5f,37,4,1.5f,74,Trim);
                    Piece(U,Face*6.5f,139,4,1.5f,130,Trim);
                }
            }
        };
        if (I>=Rooms::Count) Bay(0,W.Length(),false);
        else
        {
            Bay(0,W.Middle()-Rooms::HalfGap,true);
            Bay(W.Middle()+Rooms::HalfGap,W.Length(),true);
            Piece(W.Middle(),0,201,Rooms::HalfGap*2,13,6,Trim,true);
        }
    }
    LowRail->SetActorEnableCollision(false);
    LowRail->SetActorHiddenInGame(true);
    Game.Map.Divided=true;
    return true;
}

void APineveilController::ShowScreens()
{
    using namespace Manor;
    if (!Game.Map.Divided) return;
    const Point Player=Game.Player.Feet;
    const FVector By=FRotator(0,Orbit,0).RotateVector({280,0,0});
    const Point Eye=Player+Point{float(-By.Y),float(By.X)};
    for (int N=0; N<Screens.Num(); ++N)
    {
        const bool Leaf=N>=LeafStart;
        const int I=Leaf ? (N-LeafStart)/2 : N;
        AActor* Frame=Screens[N];
        const float Gap=I<Rooms::Count?Game.Map.Gap[I]:0.f;
        if (Leaf) Frame->SetActorLocation(Position(LeafCentre(I,(N-LeafStart)%2?1:-1,Gap)));
        const bool Cut=Rooms::Crosses(I,Player,Eye,14,Gap);
        const bool Was=Frame->ActorHasTag(TEXT("Section"));
        if (Cut==Was) continue;
        if (Cut) Frame->Tags.Add(TEXT("Section")); else Frame->Tags.Remove(FName(TEXT("Section")));
        TInlineComponentArray<UStaticMeshComponent*> Parts(Frame);
        for (auto* Part : Parts)
            if (Part->ComponentHasTag(TEXT("CutUpper"))) Part->SetHiddenInGame(Cut);
    }
}

int APineveilController::PanelAt(FVector2D& Pixel,float Scale) const
{
    using namespace Manor;
    float X,Y;
    if (!Game.Map.Divided || Outside(Game.Player.Feet) || !GetMousePosition(X,Y)) return -1;
    for (int I=0; I<Rooms::Count; ++I)
    {
        if (I==Rooms::Bath && (Game.Bath.Occupied() || Game.Home.Task==Occupation::Toilet)) continue;
        const Point Knob=Rooms::GripAt(I,Game.Map.Gap[I]);
        const int Block=Rooms::Obstacle(Game.Map,Game.Player.Feet,Knob);
        if (Block>=0 && Block!=I) continue;
        const float Height=Screens[I]->ActorHasTag(TEXT("Section"))?62.f:Rooms::Grip;
        if (!ScreenAt(Knob,Height,Pixel)) continue;
        const FVector2D D=(FVector2D(X,Y)-Pixel)/Scale;
        if (D.Size()<25 || (FMath::Abs(D.X)<20 && D.Y>=-65 && D.Y<=0)) return I;
    }
    return -1;
}
