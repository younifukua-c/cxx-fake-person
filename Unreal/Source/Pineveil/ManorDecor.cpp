#include "ManorDecor.h"
#include "ManorFloor.h"
#include "CoreMinimal.h"
#include "Components/DirectionalLightComponent.h"
#include "Components/PointLightComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/StaticMesh.h"
#include "Engine/World.h"
#include "EngineUtils.h"
#include "Materials/MaterialInterface.h"

namespace ManorDecor
{
UMaterialInterface* Master(const FString& Finish)
{
    const FString Path=TEXT("/Game/Pineveil/Daily/Masters8K/M_")+Finish+TEXT(".M_")+Finish;
    return LoadObject<UMaterialInterface>(nullptr,*Path);
}

namespace
{
void Bind(UStaticMeshComponent* Mesh)
{
    const FString Names[]={TEXT("Earth_0"),TEXT("Road_1"),TEXT("Wood_11"),TEXT("Wood_12"),
        TEXT("Roof_14"),TEXT("Wood_15"),TEXT("Wood_24"),TEXT("Wood_25"),TEXT("Wood_26"),
        TEXT("Stone_134"),TEXT("Stone_135"),TEXT("Wood_158"),TEXT("Floor_200"),
        TEXT("Floor_201"),TEXT("Floor_202"),TEXT("Wood_301"),TEXT("Wood_302"),
        TEXT("Wood_303"),TEXT("Wood_304"),TEXT("Leather_317"),TEXT("Leather_322"),TEXT("Leather_332")};
    for (const FString& Name : Names)
    {
        FString Family, Id;
        Name.Split(TEXT("_"),&Family,&Id);
        const int32 Index=Mesh->GetMaterialIndex(FName(*(TEXT("PineFinish")+Id)));
        if (Index==INDEX_NONE) continue;
        if (auto* Surface=Master(Name)) Mesh->SetMaterial(Index,Surface);
        else UE_LOG(LogTemp,Error,TEXT("Pineveil missing surface %s"),*Name);
    }
}
}

void FinishRoom(UWorld* World)
{
    // Only override the room components used by the approved still, never shared assets.
    const FName Groups[]={TEXT("Estate_soil"),TEXT("Courtyard_setts"),TEXT("Entry_porch"),
        TEXT("Outhouse"),TEXT("Hayloft"),TEXT("Oak_floor"),TEXT("desk"),TEXT("tea"),
        TEXT("dining"),TEXT("dining_east"),TEXT("dining_west"),TEXT("dining_far"),
        TEXT("dining_near"),TEXT("sofa"),TEXT("fireside"),TEXT("Lodge")};
    for (TActorIterator<AActor> It(World); It; ++It)
    {
        AActor* A=*It;
        if (auto* Mesh=A->FindComponentByClass<UStaticMeshComponent>())
        {
            for (FName Tag : Groups) if (A->ActorHasTag(Tag)) { Bind(Mesh); break; }
            if (A->ActorHasTag(TEXT("dining_near")))
            {
                Mesh->SetMobility(EComponentMobility::Movable);
                const auto D=Manor::NearChairOffset;
                A->AddActorWorldOffset(FVector(D.X,D.Y,0));
            }
            if (A->ActorHasTag(TEXT("dining_east")))
            {
                Mesh->SetMobility(EComponentMobility::Movable);
                A->AddActorWorldOffset(FVector(Manor::EastChairOffset,0,0));
                const auto Draw=Manor::SeatDraw;
                A->AddActorWorldOffset(FVector(Draw.X,Draw.Y,0));
            }
            if (A->ActorHasTag(TEXT("FarmhouseFront"))) Mesh->SetCastHiddenShadow(true);
        }
        if (auto* Light=A->FindComponentByClass<UDirectionalLightComponent>())
        {
            if (A->ActorHasTag(TEXT("Cloud fill")) || A->ActorHasTag(TEXT("Sky bounce")))
                Light->SetIntensity(0);
            if (A->ActorHasTag(TEXT("Cloudbreak")))
            {
                Light->SetCastShadows(true);
                Light->SetLightSourceAngle(4);
                Light->SetIndirectLightingIntensity(1);
            }
        }
        if (auto* Lamp=A->FindComponentByClass<UPointLightComponent>())
        {
            const auto At=A->GetActorLocation();
            if (At.X>1710 || At.Y>1880) continue;
            if (FMath::Abs(At.X-702)<.1 && FMath::Abs(At.Y-701)<.1)
            {
                A->SetActorLocation(FVector(676.8,626.96,226));
                Lamp->SetSourceRadius(12);
            }
            Lamp->SetCastShadows(true);
        }
    }
}

AActor* InstallDoor(UWorld* World)
{
    UStaticMesh* Board=LoadObject<UStaticMesh>(nullptr,TEXT("/Engine/BasicShapes/Cube.Cube"));
    UStaticMesh* Knob=LoadObject<UStaticMesh>(nullptr,TEXT("/Engine/BasicShapes/Sphere.Sphere"));
    auto* Oak=Master(TEXT("Wood_11"));
    auto* Edge=Master(TEXT("Wood_302"));
    if (!Board || !Knob || !Oak || !Edge) return nullptr;
    AActor* Door=World->SpawnActor<AActor>();
    if (!Door) return nullptr;
    auto* Hinge=NewObject<USceneComponent>(Door);
    Door->SetRootComponent(Hinge);
    Hinge->RegisterComponent();
    using Manor::Entry;
    Door->SetActorLocation(FVector(Entry::Hinge.X,Entry::Hinge.Y,0));
    // The planks stop before the porch. This board stays in the frame when
    // the moving leaf turns. Only its top may support a doorway click.
    auto* Apron=NewObject<UStaticMeshComponent>(Door,TEXT("OakThreshold"));
    Apron->SetupAttachment(Hinge);
    Apron->SetAbsolute(true,true,true);
    Apron->SetStaticMesh(Board);
    Apron->SetMaterial(0,Oak);
    Apron->SetCollisionEnabled(ECollisionEnabled::QueryOnly);
    Apron->SetCollisionResponseToChannel(ECC_Visibility,ECR_Block);
    const auto Axis=Entry::Along;
    const auto Center=Entry::Hinge+Axis*(Entry::Width/2)+Manor::Point{-Axis.Y,Axis.X}*Entry::ApronOffset;
    Apron->SetWorldLocationAndRotation(FVector(Center.X,Center.Y,-2.5),FVector(Axis.X,Axis.Y,0).Rotation());
    Apron->SetWorldScale3D(FVector(Entry::Width,Entry::ApronDepth,6)*.01);
    Apron->ComponentTags.Add(TEXT("OakThreshold"));
    Apron->RegisterComponent();
    auto Part=[&](UStaticMesh* Form, FVector At, FVector Size, UMaterialInterface* Finish)
    {
        auto* Mesh=NewObject<UStaticMeshComponent>(Door);
        Mesh->SetupAttachment(Hinge);
        Mesh->SetStaticMesh(Form);
        Mesh->SetMaterial(0,Finish);
        Mesh->SetRelativeLocation(At);
        Mesh->SetRelativeScale3D(Size*.01);
        Mesh->SetCollisionEnabled(ECollisionEnabled::NoCollision);
        Mesh->RegisterComponent();
    };
    Part(Board,{Entry::Width/2,0,101},{Entry::Width,4,202},Oak);
    for (int I=0; I<3; ++I)
        Part(Board,{Entry::Width/2,0,10.+I*91.},{Entry::Width,2*Entry::HalfTrim,12},Edge);
    for (int I=0; I<2; ++I)
    {
        Part(Board,{7.+102.*I,0,101},{12,6,202},Edge);
        Part(Knob,{Entry::Knob,14.*I-7.,94},{9,11,9},Edge);
    }
    return Door;
}
}
