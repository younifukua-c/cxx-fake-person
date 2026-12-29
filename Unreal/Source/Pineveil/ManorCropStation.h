#pragma once
#include "CoreMinimal.h"
#include "ManorCrops.h"
#include "ManorWorkPoint.h"

class USkeletalMeshComponent;
class UMaterialInstanceDynamic;

// Optional approved kit. Every tray, seed, crop and can is a persistent
// component. Neither the controller nor a saved quantity spawns assets.
struct FManorCropStation
{
    bool Bind(AActor& Owner,USkeletalMeshComponent* Body,AActor* WaterSource);
    bool Owns(const AActor* Actor) const { return Actor && Kit.Get()==Actor; }
    Manor::Cultivation* Active() { return Enabled ? &Stock : nullptr; }
    void Select(const FHitResult& Hit,ACharacter& Player,const Manor::Session& Game,const Manor::Ecology& Yard);
    void Hold(ACharacter& Player,Manor::Session& Game,Manor::Ecology& Yard);
    void Update(const Manor::Session& Game,const Manor::Ecology& Yard);
    void Cancel() { Work.Cancel(); }
    bool Store(const Manor::Session& Game,FString& Id,TArray<double>& Values) const;
    bool Read(const FString& Id,const TArray<double>& Values,Manor::Session& Saved,Manor::Cultivation& Next) const;
    void Restore(bool Present,const Manor::Cultivation& Next,const Manor::Session& Game);

private:
    using Mesh=TWeakObjectPtr<UStaticMeshComponent>;
    struct Portable
    {
        Mesh Part;
        FTransform Home;
        FName Hand;
        Manor::GripSpec Grip{};
        TWeakObjectPtr<UMaterialInstanceDynamic> Material;
        bool Bind(UStaticMeshComponent* PartToBind,USkeletalMeshComponent& Body);
        void Align(FName Anchor,const FTransform& Destination) const;
    };
    struct Tray
    {
        Mesh Rest;
        Portable Seed,Fruit[3];
    };
    struct Bed
    {
        Mesh Soil,Vine,TomatoShoot,GreenShoot;
    };
    struct Tool
    {
        Mesh Rest;
        Portable Can;
        FTransform RestPose() const { return Can.Home*Rest->GetComponentTransform(); }
    };
    bool Enabled=false;
    FString Layout;
    TWeakObjectPtr<AActor> Kit;
    TWeakObjectPtr<USkeletalMeshComponent> Holder;
    TArray<Bed> Beds;
    TArray<Tray> Trays;
    TArray<Tool> Tools;
    Mesh Tap,Tank;
    bool Connected() const;
    int64 Displayed=-1;
    Manor::Cultivation Stock;
    Manor::FieldWork Work;
    FManorWorkPoint Point;
    const Portable* Find(Manor::FieldItem What) const;
    bool Intact() const;
    bool Touch(ACharacter& Player,const Manor::Session& Game,const Manor::FieldTarget& Action,
        const Manor::Ecology& Yard) const;
    void Display(const Manor::Session& Game);
};
