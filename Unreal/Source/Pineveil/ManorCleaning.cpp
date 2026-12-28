#include "PineveilPlay.h"
#include "Animation/SkeletalMeshActor.h"
#include "Components/SkeletalMeshComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/StaticMesh.h"
#include "Engine/StaticMeshActor.h"
#include "Engine/World.h"
#include "Materials/MaterialInstanceDynamic.h"

bool APineveilController::BindCleaning()
{
    using namespace Manor;
    auto* Frame=LoadObject<UStaticMesh>(nullptr,TEXT("/Game/Pineveil/Daily/Furniture/Cleaning_Stand.Cleaning_Stand"));
    auto* Brush=LoadObject<UStaticMesh>(nullptr,TEXT("/Game/Pineveil/Daily/Furniture/Cleaning_Broom.Cleaning_Broom"));
    auto* Yarn=LoadObject<UStaticMesh>(nullptr,TEXT("/Game/Pineveil/Daily/Furniture/Cleaning_Mop.Cleaning_Mop"));
    auto* Grain=LoadObject<UStaticMesh>(nullptr,TEXT("/Engine/BasicShapes/Sphere.Sphere"));
    if (!Frame || !Brush || !Yarn || !Grain) return false;
    auto* Holder=GetWorld()->SpawnActor<AStaticMeshActor>();
    if (!Holder) return false;
    Holder->Tags.Add(TEXT("UtilityRack"));
    auto* Root=Holder->GetStaticMeshComponent();
    Root->SetMobility(EComponentMobility::Movable);
    Root->SetStaticMesh(Frame);
    Root->SetCollisionEnabled(ECollisionEnabled::QueryOnly);
    Root->SetCollisionResponseToChannel(ECC_Visibility,ECR_Block);
    const auto Rack=Storage::RackFrame(Game.Map.Parts());
    const auto A=Rack.Origin, U=Rack.X;
    Holder->SetActorLocationAndRotation(FVector(A.X,A.Y,0),FVector(U.X,U.Y,0).Rotation());
    auto Part=[&](UStaticMesh* Shape)
    {
        auto* M=NewObject<UStaticMeshComponent>(Holder);
        M->SetupAttachment(Root);
        M->SetMobility(EComponentMobility::Movable);
        M->SetStaticMesh(Shape);
        M->SetCollisionEnabled(ECollisionEnabled::NoCollision);
        M->RegisterComponent();
        return M;
    };
    Tableware[Storage::Broom]=Part(Brush);
    Tableware[Storage::Mop]=Part(Yarn);
    // Two partial sole marks, with loose grains on top. No gameplay state
    // belongs to the marks and they never block a ray or a movement sweep.
    for (int I=0; I<22; ++I)
    {
        const bool Loose=I>=8;
        auto* M=Part(Grain);
        const int Side=I%2 ? 1 : -1;
        const double X=Loose ? 14*FMath::Cos(I*2.4) : 6*Side;
        const double Y=Loose ? 13*FMath::Sin(I*1.8) : 3*Side+4*(I/2)-6;
        M->SetWorldLocation(FVector(Game.Mat.X+X,Game.Mat.Y+Y,Loose?.23:0));
        M->SetWorldScale3D(Loose ? FVector(.018,.011,.009) : FVector(.077,.029,.002));
        M->SetWorldRotation(FRotator(0,Side*12,0));
        M->SetCastShadow(Loose);
        if (auto* Mud=M->CreateDynamicMaterialInstance(0))
            Mud->SetVectorParameterValue(TEXT("Color"),Loose?FLinearColor(.18,.098,.038):FLinearColor(.06,.033,.016));
        FootSoil.Add(M);
    }
    Game.HasRack=true;
    return true;
}

void APineveilController::ShowCleaning()
{
    using namespace Manor;
    const auto U=Storage::Along;
    const auto Axis=Storage::RackFrame(Game.Map.Parts()).X;
    const FVector HolderDirection(Axis.X,Axis.Y,0);
    const FVector Across(U.X,U.Y,0);
    for (int I=Storage::Broom; I<=Storage::Mop; ++I)
    {
        auto* M=Tableware[I].Get();
        const auto Site=Game.Dishes.Items[I].Place;
        const bool Borrowed=Site==BowlPlace::Resident;
        if (Borrowed || Site==BowlPlace::Held)
        {
            M->SetHiddenInGame(Borrowed && !Game.Visible());
            auto* Actor=Borrowed ? Father.Get() : Son.Get();
            const auto Hand=Actor->GetSkeletalMeshComponent()->GetSocketLocation(TEXT("Hand_R"));
            const float Time=Borrowed ? Game.Sweeping : Game.Brushing;
            const auto Feet=Borrowed ? Game.Father.Feet : Game.Player.Feet;
            FVector Foot(Hand.X,Hand.Y,FMath::Max(Hand.Z-92.,double(Height(Feet))+6.));
            if (Time>0)
            {
                const double Angle=Time*2*PI;
                Foot=FVector(Game.Mat.X+7*FMath::Cos(Angle),Game.Mat.Y+12*FMath::Sin(Angle),0);
            }
            M->SetWorldLocationAndRotation(Foot,FRotationMatrix::MakeFromZ(Hand-Foot).Rotator());
            continue;
        }
        const Point P=Game.Dishes.At(I,Game.Map.Parts());
        M->SetHiddenInGame(Outside(P)!=Outside(Game.Player.Feet) || !Game.Sees(P));
        if (Site==BowlPlace::Shelf)
            M->SetWorldLocationAndRotation(FVector(P.X,P.Y,Storage::Suspended),
                HolderDirection.Rotation());
        else
        {
            const float Rise=I==Storage::Broom ? 3.94f : 11.85f;
            const auto End=P-Storage::End(I);
            const FVector Shaft=Across+FVector(0,0,(1.86f-Rise)/Storage::Length(I));
            M->SetWorldLocationAndRotation(FVector(End.X,End.Y,Height(P)+Rise),
                FRotationMatrix::MakeFromZX(Shaft,FVector(-U.Y,U.X,0)).Rotator());
        }
    }
    const bool Inside=!Outside(Game.Player.Feet) && Game.Sees(Game.Mat);
    for (int I=0; I<FootSoil.Num(); ++I) FootSoil[I]->SetHiddenInGame(!Inside || Game.Soil<(I<8 ? 1 : 2));
}

bool APineveilController::CleanAt(FVector2D& Pixel,float Scale) const
{
    float X,Y;
    if (!Game.CanClean() || !GetMousePosition(X,Y) ||
        !ScreenAt(Game.Mat,0,Pixel)) return false;
    const FVector2D Delta=(FVector2D(X,Y)-Pixel)/Scale;
    return Delta.Size()<=FMath::Max(20.f,21*Zoom/1.54f) ||
        (FMath::Abs(Delta.X)<=20 && Delta.Y>=-60 && Delta.Y<=0);
}
