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
    auto* Plate=LoadObject<UStaticMesh>(nullptr,
        TEXT("/Game/Pineveil/Daily/Furniture/Crockery_Plate.Crockery_Plate"));
    auto* Pair=LoadObject<UStaticMesh>(nullptr,
        TEXT("/Game/Pineveil/Daily/Furniture/Crockery_Chopsticks.Crockery_Chopsticks"));
    if (!Old || !Wood || !Utility || !China || !Plate || !Pair) return false;
    if (!Dining || !SupportsDish(Dining->FindComponentByClass<UStaticMeshComponent>(),
            Storage::Dining(0,Game.Map.Parts()),TableHeight)) return false;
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
    if (!SupportsDish(Old,Storage::Shelf(Storage::Plan,Game.Map.Parts()),Storage::PlanZ) || !BindPlan(Store)) return false;
    Tableware.SetNum(Storage::Count);
    for (int I=0; I<Storage::Count; ++I)
    {
        if (I==Storage::Plan || Storage::Tool(I)) continue;
        if (Storage::Setting(I) && (!SupportsDish(Root,Storage::Shelf(I),Storage::SideShelfZ) ||
            !SupportsDish(Dining->FindComponentByClass<UStaticMeshComponent>(),Storage::Dining(I,Game.Map.Parts()),TableHeight))) return false;
        auto* Item=NewObject<UStaticMeshComponent>(Cabinet);
        Item->SetupAttachment(Root);
        Item->SetMobility(EComponentMobility::Movable);
        Item->SetStaticMesh(I==Storage::Plate ? Plate : I==Storage::Chopsticks ? Pair : China);
        Item->SetCollisionEnabled(ECollisionEnabled::NoCollision);
        Item->RegisterComponent();
        Tableware[I]=Item;
    }
    return true;
}

void APineveilController::ShowDishes()
{
    using namespace Manor;
    const auto& Rack=Game.Dishes;
    ShowPlan();
    for (int I=0; I<Tableware.Num(); ++I)
    {
        if (I==Storage::Plan || Storage::Tool(I)) continue;
        auto* Mesh=Tableware[I].Get();
        const Point P=Rack.At(I,Game.Map.Parts());
        const bool Held=Rack.Items[I].Place==BowlPlace::Held;
        if (Storage::Setting(I))
        {
            const auto F=Game.Player.Facing;
            const Point Axis=Held ? Point{F.Y,-F.X} :
                Rack.Items[I].Place==BowlPlace::Shelf ? Crockery::Back().Axis() : Game.Map.Parts().Dining.Vector(Storage::TableAxis);
            Mesh->SetWorldRotation(FVector(Axis.X,Axis.Y,0).Rotation());
        }
        Mesh->SetHiddenInGame(!Held && (Outside(P)!=Outside(Game.Player.Feet) || !Game.Sees(P)));
        if (Held)
        {
            // Table proxy only. Replace with the fitted palm contact from the serving clip.
            const auto F=Game.Player.Facing;
            const auto Hand=Son->GetSkeletalMeshComponent()->GetSocketLocation(TEXT("Hand_R"));
            const float Forward=I==Storage::Plate ? 10 : I==Storage::Chopsticks ? 3 : 7;
            Mesh->SetWorldLocation(Hand+FVector(Forward*F.X,Forward*F.Y,I==Storage::Chopsticks ? 0 : -4));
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
        Offer(Held,Storage::Shelf(Held,Game.Map.Parts()),Storage::PlanZ,18,BowlPlace::Shelf);
    else if (Storage::Tool(Held))
        Offer(Held,Storage::Shelf(Held,Game.Map.Parts()),100,28,BowlPlace::Shelf);
    else if (Held>=0)
    {
        if (Storage::Setting(Held))
            Offer(Held,Storage::Shelf(Held,Game.Map.Parts()),Storage::SideShelfZ+1,18,BowlPlace::Shelf);
        else for (int I=0; I<Crockery::Stacks; ++I)
            Offer(Held,Crockery::Shelf(I),Crockery::Surface(I)+8,20,BowlPlace::Shelf);
        const auto Target=Storage::Dining(Held,Game.Map.Parts());
        if (Rack.Empty(BowlPlace::Table,Target,Held))
            Offer(Held,Target,TableHeight+3,24,BowlPlace::Table);
    }
    else
    {
        for (int I=0; I<Storage::Count; ++I)
        {
            if (!Rack.Top(I) || Rack.Items[I].Place==BowlPlace::Resident) continue;
            if (Storage::Tool(I))
            {
                const bool Flat=Rack.Items[I].Place==BowlPlace::Floor;
                for (int N=-3; N<=3; ++N)
                {
                    const Point P=Flat ? Rack.At(I,Game.Map.Parts())+Storage::End(I)*(N/3.f) : Rack.At(I,Game.Map.Parts());
                    Offer(I,P,Rack.BaseHeight(I)+(Flat?3:70+20*N),15,BowlPlace::Held);
                }
                continue;
            }
            const float Center=I==Storage::Plate ? 1.5f : (I==Storage::Plan || I==Storage::Chopsticks) ? .3f : 4.f;
            Offer(I,Rack.At(I,Game.Map.Parts()),Rack.BaseHeight(I)+Center,I==Storage::Plan?15:14,BowlPlace::Held);
        }
    }
    return Pick;
}
