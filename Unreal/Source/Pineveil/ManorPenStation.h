#pragma once

#include "CoreMinimal.h"
#include "ManorPen.h"

class ACharacter;
class AActor;
struct FHitResult;
class UStaticMeshComponent;
class USkeletalMeshComponent;

// Bound once to one authored stall. An incomplete or duplicate station never
// unlocks an invisible action. Weak references never keep a streamed level alive.
struct FManorPenStation
{
    FName Id;
    Manor::PenStock Stock;
    Manor::PenWork Work;
    int32 Capacity() const { return Rack.Num(); }
    bool Installed() const;
    bool Bind(AActor& Owner);
    void Refresh(const Manor::Ecology* Yard,unsigned Seed,bool Force=false);
    void Select(const FHitResult& Hit,ACharacter& Player,const Manor::Session& Game,
        const Manor::Ecology& Yard,unsigned Seed);
    void Hold(ACharacter& Player,const Manor::Session& Game,Manor::Ecology& Yard,unsigned Seed);
private:
    using Part=TWeakObjectPtr<UStaticMeshComponent>;
    Part Hopper,Tap,Egg,Gate,Selected;
    TWeakObjectPtr<USkeletalMeshComponent> Bird,Spare;
    TArray<Part> Rack;
    FVector Start,Touch;
    FTransform Fixture;
    int64 LastMinute=-1;
    bool Contact(ACharacter& Player,const Manor::Session& Game,Manor::PenUse Request) const;
};
