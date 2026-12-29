#pragma once

#include "CoreMinimal.h"
#include "AI/Navigation/NavigationTypes.h"

class ACharacter;

// One transient Recast query per walker. Intent and knowledge live with the
// caller. A path is never evidence of arrival, nor part of a save.
struct FManorNavigation
{
    static void BindFloor(UWorld* World,const FBox& Floor);
    FVector Direction(ACharacter& Who,const FVector& Destination,float Dt);
    void Cancel();
    void ObstacleChanged();
    bool Waiting() const { return Failures>=MaxAttempts; }
    bool Exhausted() const { return Waiting() && !AwaitingBuild; }
    FString Summary() const;
private:
    static constexpr int32 MaxAttempts=3;
    FNavPathSharedPtr Path;
    TOptional<FVector> Target;
    int32 Next=1, Failures=0;
    struct FAnswer { FNavPathSharedPtr Path; bool Ready=false; };
    TSharedPtr<FAnswer> Pending;
    uint32 Queries=0, Changes=0, Invalidated=0, Stalls=0, Rejected=0;
    uint32 Goals=0, Replans=0, Reused=0;
    bool Attempted=false;
    float Retry=0, Elapsed=0;
    double Best=0;
    bool Direct=false, AwaitingBuild=false;
    void Drop();
    void Failed();
    void Request(ACharacter& Who);
};
