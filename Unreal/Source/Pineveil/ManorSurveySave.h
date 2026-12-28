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
};
