#pragma once

#include "CoreMinimal.h"
#include "GameFramework/SaveGame.h"
#include "ManorSurveySave.generated.h"

USTRUCT()
struct FManorPlacement
{
    GENERATED_BODY()
    UPROPERTY(SaveGame)
    FName Item;
    UPROPERTY(SaveGame)
    int32 Slot=INDEX_NONE;
    UPROPERTY(SaveGame)
    FName Mesh;
    // Empty only for the player's held instance. Local then uses the player frame.
    UPROPERTY(SaveGame)
    FName Support;
    UPROPERTY(SaveGame)
    FTransform Local=FTransform::Identity;
    UPROPERTY(SaveGame)
    FName Take;
};

// N01 only. Dusk uses its own byte archive and slot in ManorSlots.cpp.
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
    // bHeld belongs exclusively to the paper. Version zero predates loose objects.
    UPROPERTY(SaveGame)
    int32 PlacementVersion=0;
    UPROPERTY(SaveGame)
    TArray<FManorPlacement> Placements;
    // Save the player's intent only. Visibility comes from the restored world.
    UPROPERTY(SaveGame)
    bool bWatching=false;

    // Missing in the single-occupant records. Do not interpret a truncated
    // family payload in a new save as an older file.
    UPROPERTY(SaveGame)
    int32 FamilyVersion=0;
    UPROPERTY(SaveGame)
    TArray<float> FamilyData;
    // FamilyVersion 2 requires this section. Empty on earlier saves.
    UPROPERTY(SaveGame)
    TArray<double> OutdoorData;
    // Optional independently of poultry. Layout identifies material, bounds,
    // grid pitch and encoding. Row-major water amounts follow the settled minute.
    UPROPERTY(SaveGame)
    FString SoilLayout;
    UPROPERTY(SaveGame)
    TArray<double> SoilFilm;
    UPROPERTY(SaveGame)
    FString CropLayout;
    UPROPERTY(SaveGame)
    TArray<double> CropData;
    // Family version 3 introduced the pen. ReserveHens is read only for v3.
    UPROPERTY(SaveGame)
    FName PenId;
    UPROPERTY(SaveGame)
    int32 RackEggs=0;
    UPROPERTY(SaveGame)
    int32 ReserveHens=0;
    // Family v4: bowl litres followed, if present, by the bird or its cleared record.
    UPROPERTY(SaveGame)
    TArray<double> ReserveData;
    UPROPERTY(SaveGame)
    int32 Day=1;
    UPROPERTY(SaveGame)
    double Minute=540;
    UPROPERTY(SaveGame)
    FVector ResidentPosition=FVector::ZeroVector;
    UPROPERTY(SaveGame)
    FVector2D ResidentFacing=FVector2D(0,-1);

    // Only the resident's evidence. Do not save paths or infer a new sighting
    // from a prop's current location during a load.
    UPROPERTY(SaveGame)
    FName Requested;
    UPROPERTY(SaveGame)
    FVector2D LastSeen=FVector2D::ZeroVector;
    UPROPERTY(SaveGame)
    FVector2D LastStand=FVector2D::ZeroVector;
    UPROPERTY(SaveGame)
    double Witnessed=-1;
    UPROPERTY(SaveGame)
    double AttendUntil=0;
    UPROPERTY(SaveGame)
    double QuietUntil=0;

    // Independent of the yard format. 0 predates this section, 1 is a
    // single resident, 2 adds a companion, 3 tracks who was addressed and watched.
    UPROPERTY(SaveGame)
    int32 HouseholdVersion=0;
    UPROPERTY(SaveGame)
    bool PlayerSoiled=false;
    UPROPERTY(SaveGame)
    bool ResidentSoiled=false;
    UPROPERTY(SaveGame)
    FName OtherId;
    UPROPERTY(SaveGame)
    TArray<float> OtherData;
    UPROPERTY(SaveGame)
    FVector OtherPosition=FVector::ZeroVector;
    UPROPERTY(SaveGame)
    FVector2D OtherFacing=FVector2D(0,-1);
    UPROPERTY(SaveGame)
    FVector2D OtherSeen=FVector2D::ZeroVector;
    UPROPERTY(SaveGame)
    FVector2D OtherStand=FVector2D::ZeroVector;
    UPROPERTY(SaveGame)
    double OtherWitnessed=-1;
    UPROPERTY(SaveGame)
    double OtherAttendUntil=0;
    UPROPERTY(SaveGame)
    double OtherQuietUntil=0;
    // OtherId is the persistent identity. Older observations always targeted the primary.
    UPROPERTY(SaveGame)
    bool bWatchingOther=false;
};
