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
#include "Misc/ConfigCacheIni.h"
#include "Engine/PointLight.h"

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

bool FinishRoom(UWorld* World, AActor* Dining)
{
    // Resolve the installed fitting once. Later furniture moves leave the ceiling intact.
    const TCHAR* Section=TEXT("Pineveil.DuskFixtures");
    FString Interior,LegacyPendant,LegacyReturn;
    float Height=0, Radius=0;
    auto* Table=Dining->FindComponentByClass<UStaticMeshComponent>();
    if (!Table || !Table->GetStaticMesh() ||
        !GConfig->GetFloat(Section,TEXT("PendantHeightCm"),Height,GGameIni) ||
        !GConfig->GetFloat(Section,TEXT("PendantRadiusCm"),Radius,GGameIni) ||
        !GConfig->GetString(Section,TEXT("Interior"),Interior,GGameIni) ||
        !GConfig->GetString(Section,TEXT("LegacyPendant"),LegacyPendant,GGameIni) ||
        !GConfig->GetString(Section,TEXT("LegacyReturn"),LegacyReturn,GGameIni)) return false;
    FVector Local=Table->GetStaticMesh()->GetBounds().Origin;
    Local.Z=Height;
    const FName Socket(TEXT("DiningHook"));
    const FVector Hook=Table->DoesSocketExist(Socket) ? Table->GetSocketLocation(Socket)
        : Table->GetComponentTransform().TransformPosition(Local);
    const FName Pendant(TEXT("Dining pendant")),Bounce(TEXT("Window return"));
    TArray<FString> Keys;
    Interior.ParseIntoArray(Keys,TEXT(","),true);
    TSet<FName> Requested;
    for (const FString& Key : Keys) Requested.Add(FName(*Key));
    Requested.Add(Pendant);
    Requested.Add(Bounce);
    TMap<FName,APointLight*> Lamps;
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
                A->AddActorLocalOffset(FVector(D.X,D.Y,0));
            }
            if (A->ActorHasTag(TEXT("dining_east")))
            {
                Mesh->SetMobility(EComponentMobility::Movable);
                A->AddActorLocalOffset(FVector(Manor::EastChairOffset,0,0));
                const auto Draw=Manor::SeatDraw;
                A->AddActorLocalOffset(FVector(Draw.X,Draw.Y,0));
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
        if (auto* Lamp=Cast<APointLight>(A))
        {
            FName Role=NAME_None;
            for (const FName& Tag : Lamp->Tags)
                if (Requested.Contains(Tag))
                {
                    if (!Role.IsNone()) return false;
                    Role=Tag;
                }
            if (Lamp->Tags.IsEmpty() && World->GetMapName().EndsWith(TEXT("Dusk")))
            {
                if (Lamp->GetName()==LegacyPendant) Role=Pendant;
                if (Lamp->GetName()==LegacyReturn) Role=Bounce;
            }
            if (Role.IsNone()) continue;
            if (Lamps.Contains(Role)) return false;
            Lamps.Add(Role,Lamp);
        }
    }
    for (FName Key : Requested)
    {
        APointLight* Actor=Lamps.FindRef(Key);
        if (!Actor)
        {
            UE_LOG(LogTemp,Error,TEXT("Pineveil missing installed light %s"),*Key.ToString());
            return false;
        }
        auto* Lamp=Actor->FindComponentByClass<UPointLightComponent>();
        if (!Lamp) return false;
        if (Key==Pendant)
        {
            if (!Actor->SetActorLocation(Hook)) return false;
            Lamp->SetSourceRadius(Radius);
        }
        Lamp->SetCastShadows(true);
    }
    return true;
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
