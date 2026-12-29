#include "ManorCropStation.h"
#include "ManorGround.h"
#include "Components/SkeletalMeshComponent.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Materials/MaterialParameters.h"
#include "Misc/DefaultValueHelper.h"

namespace
{
int32 Measure(const UStaticMeshComponent& Part,int32 I)
{
    if (!Part.ComponentTags.IsValidIndex(I)) return 0;
    const FString S=Part.ComponentTags[I].ToString();
    int32 N=0;
    if (!FDefaultValueHelper::ParseInt(*S,N) || N<=0 || FString::FromInt(N)!=S) return 0;
    return N;
}

// A single seed may weigh less than a gram. Only water quantities are
// integer millilitres. Do not round the grip or substitute a default mass.
float GripMeasure(const UStaticMeshComponent& Part,int32 I)
{
    const FString S=Part.ComponentTags[I].ToString();
    float Value=0;
    return S.IsNumeric() && FDefaultValueHelper::ParseFloat(S,Value) &&
        FMath::IsFinite(Value) && Value>0 ? Value : 0.f;
}

bool Usable(const UStaticMeshComponent* M)
{
    return M && M->GetStaticMesh() && M->GetMaterial(0) && M->GetVisibleFlag() &&
        M->IsQueryCollisionEnabled() && M->GetCollisionResponseToChannel(ECC_Visibility)==ECR_Block;
}

UStaticMeshComponent* Child(UStaticMeshComponent& Root,FName Tag)
{
    UStaticMeshComponent* Found=nullptr;
    for (USceneComponent* Node : Root.GetAttachChildren())
    {
        if (!Node || Node->ComponentTags.IsEmpty() || Node->ComponentTags[0]!=Tag) continue;
        auto* M=Cast<UStaticMeshComponent>(Node);
        if (Found || !M || M->GetOwner()!=Root.GetOwner() || !M->GetStaticMesh() || !M->GetMaterial(0)) return nullptr;
        Found=M;
    }
    return Found;
}

bool OnGardenSoil(const UStaticMeshComponent& Bed)
{
    if (!Bed.DoesSocketExist(TEXT("Base"))) return false;
    const auto Base=Bed.GetSocketLocation(TEXT("Base"));
    const FVector Up(0,0,1);
    FHitResult Hit;
    const FCollisionQueryParams Query(SCENE_QUERY_STAT(CropSupport),true,Bed.GetOwner());
    return Bed.GetWorld()->LineTraceSingleByChannel(Hit,Base+Up,Base-Up,ECC_Visibility,Query) &&
        Hit.GetActor() && Hit.GetActor()->ActorHasTag(TEXT("Role.Soil")) && Hit.ImpactNormal.Z>.95;
}
}

bool FManorCropStation::Portable::Bind(UStaticMeshComponent* M,USkeletalMeshComponent& Body)
{
    if (!Usable(M) || M->GetMobility()!=EComponentMobility::Movable || !M->DoesSocketExist(TEXT("Grip")) ||
        M->ComponentTags.Num()<6 || !M->GetComponentScale().Equals(FVector::OneVector,.001)) return false;
    Hand=M->ComponentTags[5];
    if (Hand.IsNone() || !Body.GetSocketByName(Hand)) return false;
    Grip={GripMeasure(*M,1)/1000.f,GripMeasure(*M,2)/1000.f,GripMeasure(*M,3),GripMeasure(*M,4)/10.f};
    if (!(Grip.MassKg>0 && Grip.Friction>0 && Grip.MaxSqueeze>0 && Grip.Opening>0)) return false;
    Part=M;
    Home=M->GetComponentTransform();
    return true;
}

bool FManorCropStation::Connected() const
{
    // The fitting includes the supply line. No second invisible reservoir.
    return Tank.IsValid() && Tap.IsValid() && Tank->GetOwner() && !Tank->GetOwner()->IsHidden() &&
        !Tank->bHiddenInGame && Tank->IsVisible() && Tank->DoesSocketExist(TEXT("GardenOutlet")) &&
        Tap->DoesSocketExist(TEXT("Inlet")) &&
        Tank->GetSocketLocation(TEXT("GardenOutlet")).Equals(Tap->GetSocketLocation(TEXT("Inlet")),.1);
}

bool FManorCropStation::Bind(AActor& Owner,USkeletalMeshComponent* Body,AActor* WaterSource)
{
    using C=Manor::Cultivation;
    if (!Body || Owner.IsHidden() || Owner.Tags.Num()!=4 || Owner.Tags[1].IsNone() ||
        Owner.Tags[3].ToString()!=Owner.GetClass()->GetPathName()) return false;
    TInlineComponentArray<UStaticMeshComponent*> Parts(&Owner);
    Parts.Sort([](const UStaticMeshComponent& A,const UStaticMeshComponent& B)
        { return A.GetFName().LexicalLess(B.GetFName()); });
    Layout=TEXT("v1/")+Owner.Tags[1].ToString()+TEXT("/")+Owner.GetClass()->GetPathName();
    int32 Declared=0,Consumed=0;
    for (auto* M : Parts)
    {
        int32 Roles=0;
        for (FName Tag : M->ComponentTags) if (Tag.ToString().StartsWith(TEXT("Crop."))) ++Roles;
        if (!Roles) continue;
        if (Roles!=1 || !M->ComponentTags[0].ToString().StartsWith(TEXT("Crop.")) ||
            !M->GetStaticMesh() || !M->GetMaterial(0) || !M->GetVisibleFlag()) return false;
        ++Declared;
        Layout+=TEXT("|")+M->GetName();
        for (FName Tag : M->ComponentTags) Layout+=TEXT("/")+Tag.ToString();
        if (const auto* Parent=M->GetAttachParent()) Layout+=TEXT("@")+Parent->GetName();
        const auto Role=M->ComponentTags[0];
        if (Role==TEXT("Crop.Soil"))
        {
            if (Beds.Num()>=C::MaxBeds || !Usable(M) || !M->DoesSocketExist(TEXT("Sow")) || !OnGardenSoil(*M))
                return false;
            auto& P=Stock.Plots[Stock.Beds++];
            P.FullDose=Measure(*M,1);
            P.Exposure=FManorGround::OpenSky(*M,M->Bounds.GetBox());
            Bed B{M,Child(*M,TEXT("Crop.Vine")),Child(*M,TEXT("Crop.TomatoShoot")),Child(*M,TEXT("Crop.GreenShoot"))};
            if (!B.Vine.IsValid() || !B.TomatoShoot.IsValid() || !B.GreenShoot.IsValid()) return false;
            for (int I=0;I<3;++I)
                if (!B.Vine->DoesSocketExist(FName(*FString::Printf(TEXT("Fruit%d"),I)))) return false;
            Beds.Add(B);
            Consumed+=4;
        }
        else if (Role==TEXT("Crop.Tray"))
        {
            if (Trays.Num()>=C::MaxLots || !Usable(M)) return false;
            Tray T;
            T.Rest=M;
            auto& Lot=Stock.Seeds[Stock.Lots++];
            auto* Seed=Child(*M,TEXT("Crop.Tomato"));
            auto* Greens=Child(*M,TEXT("Crop.Greens"));
            if (bool(Seed)==bool(Greens) || !T.Seed.Bind(Seed?Seed:Greens,*Body)) return false;
            Lot.Kind=Seed ? Manor::Plant::Tomato : Manor::Plant::Greens;
            for (int I=0;I<Lot.Slots();++I)
            {
                auto* Item=Child(*M,FName(*FString::Printf(TEXT("Crop.Harvest%d"),I)));
                if (!T.Fruit[I].Bind(Item,*Body) || !Item->DoesSocketExist(TEXT("Stem"))) return false;
                if (Seed)
                {
                    float Value=0;
                    if (!Item->GetMaterial(0)->GetScalarParameterValue(FHashedMaterialParameterInfo(TEXT("Ripeness")),Value))
                        return false;
                    T.Fruit[I].Material=Item->CreateDynamicMaterialInstance(0);
                    if (!T.Fruit[I].Material.IsValid()) return false;
                }
            }
            Trays.Add(T);
            Consumed+=2+Lot.Slots();
        }
        else if (Role==TEXT("Crop.Cradle"))
        {
            if (Tools.Num()>=C::MaxCans || !Usable(M)) return false;
            Tool T;
            T.Rest=M;
            auto* Can=Child(*M,TEXT("Crop.Can"));
            if (!T.Can.Bind(Can,*Body) || !Can->DoesSocketExist(TEXT("Spout")) ||
                !Can->DoesSocketExist(TEXT("Fill")) || !Can->DoesSocketExist(TEXT("FillEdge"))) return false;
            T.Can.Grip.Hook=true;
            T.Can.Home=T.Can.Home.GetRelativeTransform(M->GetComponentTransform());
            Stock.Tools[Stock.Cans++].Capacity=Measure(*Can,6);
            Tools.Add(T);
            Consumed+=2;
        }
        else if (Role==TEXT("Crop.CisternTap"))
        {
            if (Tap.IsValid() || !Usable(M) || !M->DoesSocketExist(TEXT("Outlet"))) return false;
            Tap=M;
            ++Consumed;
        }
    }
    if (Declared!=Consumed || !Stock.Valid({}) || (Stock.Cans>0)!=Tap.IsValid()) return false;
    if (WaterSource && Tap.IsValid())
    {
        TInlineComponentArray<UStaticMeshComponent*> Supply(WaterSource);
        for (auto* M : Supply) if (M->ComponentHasTag(TEXT("Pen.Cistern"))) Tank=M;
    }
    if (Tap.IsValid() && !Connected())
        UE_LOG(LogTemp,Warning,TEXT("N01 watering can fill disabled: no physical cistern connection"));
    Holder=Body;
    Kit=&Owner;
    Enabled=true;
    return true;
}
