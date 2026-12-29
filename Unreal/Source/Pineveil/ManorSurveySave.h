#pragma once

#include "CoreMinimal.h"
#include "GameFramework/SaveGame.h"
#include "ManorSurveySave.generated.h"

// Only the opt-in N01 walkthrough. Dusk sessions retain their existing wire format.
UCLASS()
class UManorSurveySave : public USaveGame
{
    GENERATED_BODY()
public:
    UPROPERTY(SaveGame)
    FName Edition;
    UPROPERTY(SaveGame)
    FVector Position=FVector::ZeroVector;
    UPROPERTY(SaveGame)
    FVector2D Facing=FVector2D(0,-1);
    UPROPERTY(SaveGame)
    TArray<FName> Adjusted;
    UPROPERTY(SaveGame)
    bool bHeld=false;
    // Save the player's intent only. Visibility comes from the restored world.
    UPROPERTY(SaveGame)
    bool bWatching=false;

    // Missing in the single-occupant records. Do not interpret a truncated
    // family payload in a new save as an older file.
    UPROPERTY(SaveGame)
    int32 FamilyVersion=0;
    UPROPERTY(SaveGame)
    TArray<float> FamilyData;
    UPROPERTY(SaveGame)
    int32 Day=1;
    UPROPERTY(SaveGame)
    double Minute=540;
    UPROPERTY(SaveGame)
    FVector ResidentPosition=FVector::ZeroVector;
    UPROPERTY(SaveGame)
    FVector2D ResidentFacing=FVector2D(0,-1);
};
