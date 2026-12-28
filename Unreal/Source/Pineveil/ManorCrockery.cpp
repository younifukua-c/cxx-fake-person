#include "PineveilPlay.h"
#include "Animation/SkeletalMeshActor.h"
#include "CollisionQueryParams.h"
#include "Components/SkeletalMeshComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/StaticMesh.h"
#include "Engine/StaticMeshActor.h"
#include "Engine/World.h"

namespace
{
// Sample the bearing ring as well as the centre. The trace must hit the
// assigned furniture, never a wall behind it or a shelf on a different tier.
bool SupportsDish(UStaticMeshComponent* Surface,Manor::Point P,float Z)
{
    if (!Surface || !Surface->IsQueryCollisionEnabled()) return false;
    const FCollisionQueryParams Query(SCENE_QUERY_STAT(PineveilCrockery),true);
    const FVector DZ(0,0,.4);
    constexpr Manor::Point Offsets[]={{0,0},{5,0},{-5,0},{0,5},{0,-5}};
    for (const auto D : Offsets)
    {
        const FVector Center(P.X+D.X,P.Y+D.Y,Z);
        FHitResult Hit;
        if (!Surface->LineTraceComponent(Hit,Center+DZ,Center-DZ,Query) || Hit.ImpactNormal.Z<.95) return false;
    }
    return true;
}
}

bool APineveilController::BuildDresser(AActor* Store,AActor* Dining)
{
    using namespace Manor;
    auto* Old=Store ? Store->FindComponentByClass<UStaticMeshComponent>() : nullptr;
    auto* Utility=LoadObject<UStaticMesh>(nullptr,
        TEXT("/Game/Pineveil/Daily/Furniture/Crockery_Utility.Crockery_Utility"));
    auto* Wood=LoadObject<UStaticMesh>(nullptr,
        TEXT("/Game/Pineveil/Daily/Furniture/Crockery_Dresser.Crockery_Dresser"));
    auto* China=LoadObject<UStaticMesh>(nullptr,
        TEXT("/Game/Pineveil/Daily/Furniture/Crockery_Bowl.Crockery_Bowl"));
    if (!Old || !Wood || !Utility || !China) return false;
    if (!Dining || !SupportsDish(Dining->FindComponentByClass<UStaticMeshComponent>(),
            Crockery::TableSpot,TableHeight)) return false;
    auto* Cabinet=GetWorld()->SpawnActor<AStaticMeshActor>();
    if (!Cabinet) return false;
    Cabinet->Tags.Add(TEXT("Crockery"));
    auto* Root=Cabinet->GetStaticMeshComponent();
    Root->SetMobility(EComponentMobility::Movable);
    Root->SetStaticMesh(Wood);
    Root->SetCollisionEnabled(ECollisionEnabled::QueryOnly);
    Root->SetCollisionResponseToChannel(ECC_Visibility,ECR_Block);
    const auto P=Crockery::Base(), V=Crockery::Back().Axis();
    Cabinet->SetActorLocationAndRotation(FVector(P.X,P.Y,0),FVector(V.X,V.Y,0).Rotation());
    for (int I=0; I<Crockery::Stacks; ++I)
        if (!SupportsDish(Root,Crockery::Shelf(I),Crockery::Surface(I))) return false;
    Old->SetMobility(EComponentMobility::Movable);
    Old->SetStaticMesh(Utility);
    if (Old->GetStaticMesh()!=Utility || Root->GetStaticMesh()!=Wood || !Root->IsQueryCollisionEnabled()) return false;
    if (!SupportsDish(Old,Storage::Shelf(Storage::Plan),Storage::PlanZ) || !BindPlan(Store)) return false;
    for (int I=0; I<Crockery::Count; ++I)
    {
        auto* BowlMesh=NewObject<UStaticMeshComponent>(Cabinet);
        BowlMesh->SetupAttachment(Root);
        BowlMesh->SetMobility(EComponentMobility::Movable);
        BowlMesh->SetStaticMesh(China);
        BowlMesh->SetCollisionEnabled(ECollisionEnabled::NoCollision);
        BowlMesh->RegisterComponent();
        Bowls.Add(BowlMesh);
    }
    return true;
}

void APineveilController::ShowDishes()
{
    using namespace Manor;
    const auto& Rack=Game.Dishes;
    ShowPlan();
    for (int I=0; I<Bowls.Num(); ++I)
    {
        auto* Mesh=Bowls[I].Get();
        const Point P=Rack.At(I);
        const bool Held=Rack.Items[I].Place==BowlPlace::Held;
        Mesh->SetHiddenInGame(!Held && (Outside(P)!=Outside(Game.Player.Feet) || !Game.Sees(P)));
        if (Held)
        {
            // Table proxy only. Replace with the fitted palm contact from the serving clip.
            const auto F=Game.Player.Facing;
            const auto Hand=Son->GetSkeletalMeshComponent()->GetSocketLocation(TEXT("Hand_R"));
            Mesh->SetWorldLocation(Hand+FVector(7*F.X,7*F.Y,-4));
        }
        else Mesh->SetWorldLocation(FVector(P.X,P.Y,Rack.BaseHeight(I)));
    }
}

int APineveilController::DishAt(FVector2D& Pixel,float Scale,Manor::BowlPlace* To) const
{
    using namespace Manor;
    float X=0,Y=0;
    if (Game.Bath.ByPlayer || Game.Location==Place::Hand || !GetMousePosition(X,Y)) return -1;
    const auto& Rack=Game.Dishes;
    const int Held=Rack.Held();
    double Best=1;
    int Pick=-1;
    auto Offer=[&](int I,Point P,float Z,float Radius,BowlPlace Site)
    {
        FVector2D At;
        if (Outside(P)!=Outside(Game.Player.Feet) || !Game.Sees(P) || !ScreenAt(P,Z,At)) return;
        const auto D=(FVector2D(X,Y)-At).Size()/(Scale*FMath::Max(11.f,Radius*Zoom/1.54f));
        if (D>Best) return;
        Best=D;
        Pixel=At;
        Pick=I;
        if (To) *To=Site;
    };
    if (Held==Storage::Plan)
        Offer(Held,Storage::Shelf(Held),Storage::PlanZ,18,BowlPlace::Shelf);
    else if (Held>=0)
    {
        // Any shelf face returns the specific bowl to its own stack.
        for (int I=0; I<Crockery::Stacks; ++I)
            Offer(Held,Crockery::Shelf(I),Crockery::Surface(I)+8,20,BowlPlace::Shelf);
        if (Rack.Empty(BowlPlace::Table,Crockery::TableSpot))
            Offer(Held,Crockery::TableSpot,TableHeight+3,24,BowlPlace::Table);
    }
    else
    {
        for (int I=0; I<Crockery::Count; ++I)
            if (Rack.Top(I)) Offer(I,Rack.At(I),Rack.BaseHeight(I)+4,14,BowlPlace::Held);
        Offer(Storage::Plan,Rack.At(Storage::Plan),Rack.BaseHeight(Storage::Plan)+.3f,15,BowlPlace::Held);
    }
    return Pick;
}
