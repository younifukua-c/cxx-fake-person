#pragma once
#include "ManorWorkPoint.h"
#include "ManorSurveySave.h"

class UStaticMesh;
class USkeletalMesh;
class UAnimInstance;

// The dish rack owns possession. Bindings index live components, not copies of
// the objects. Only the unresolved reach and its swept movement are transient.
struct FManorCarry
{
    bool Register(AActor& Actor,FName Id);
    bool Bind(ACharacter& Player);
    bool Select(const FHitResult& Hit,ACharacter& Player,const Manor::Session& Game);
    void Cancel() { Intent.Reset(); }
    bool Busy() const { return Intent.IsSet(); }
    bool Advance(ACharacter& Player,Manor::Session& Game,float Dt);
    bool FreeHand(const Manor::Session& Game) const;
    AActor* HeldActor(const Manor::Session& Game) const;
    bool Blocks(const FVector& Centre,const FVector& Half,const FQuat& Rotation) const;
    bool Target(const Manor::Session& Game,FName& Item,FName& Take,FTransform& Goal,
        float& MassKg,bool& Held,bool& Placing) const;

    bool Store(const Manor::Session& Game,const ACharacter& Player,UManorSurveySave& Record) const;
    bool Compatible(const UManorSurveySave& Record) const;
    bool BeginRegrip(const UManorSurveySave& Record,const ACharacter& Player,const Manor::Session& Game);
    bool Regripped(const ACharacter& Player,float Dt);
    void Resume(const ACharacter& Player);
    bool Restore(const UManorSurveySave& Record,Manor::Session& Saved,ACharacter& Player,
        const TArray<ACharacter*>& Occupants,const TArray<FVector>& People,TArray<FManorPlacement>& Before);
    void Rollback(const TArray<FManorPlacement>& Before);
    void IgnoreCurrent(FCollisionQueryParams& Query) const;

private:
    using Part=TWeakObjectPtr<UStaticMeshComponent>;
    struct FItem
    {
        FName Id,Origin,Base,Mesh,Take;
        Part Object;
        TWeakObjectPtr<UStaticMesh> Source;
        FTransform Initial;
        uint8 Hands=0;
        bool Ready() const;
    };
    struct FIntent
    {
        int32 Slot=INDEX_NONE;
        FManorWorkPoint Point;
        FName Destination;
        bool Rejoining=false;
        FTransform Goal;
        double Remaining=3.;
    };
    TMap<FName,Part> Supports,Articles;
    TMap<int32,FItem> Items;
    TOptional<FIntent> Intent;
    TWeakObjectPtr<USkeletalMesh> Body;
    TWeakObjectPtr<UAnimInstance> Animation;
    FTransform SafePlayer;
    bool Blocked=false;
    static constexpr double MaxArcSegment=.25;
    static constexpr int MaxSweepSteps=120;
    bool Rest(const FItem& Item,FName Base,const FTransform& At,const TArray<AActor*>* Ignore=nullptr) const;
    bool Clear(const FItem& Item,const FTransform& At,bool Sweep,const TArray<AActor*>* Ignore=nullptr) const;
    bool Wrist(const FItem& Item,const ACharacter& Player,FTransform& World,bool& Attached,bool& Released) const;
    bool Reach(ACharacter& Player,const Manor::Session& Game,const FItem& Item) const;
    static bool Aligned(const FTransform& Pose,const FTransform& Target);
};
