#pragma once
#include "CoreMinimal.h"
#include "ManorEcology.h"

class ACharacter;
class UStaticMeshComponent;
class UMaterialInstanceDynamic;

// One continuous support, independent finish instances. The grid and static
// rain cover come from the bound level. Only the film survives a reload.
struct FManorGround
{
    bool Bind(UStaticMeshComponent* Soil,const TArray<UStaticMeshComponent*>& Faces);
    static double OpenSky(const UStaticMeshComponent& Soil,const FBox& Face);
    void Advance(const Manor::Ecology& Yard,unsigned Seed);
    void SampleFeet(const ACharacter& Player,const ACharacter& Resident,const Manor::Ecology& Yard,unsigned Seed);
    TOptional<double> PlayerFilm,ResidentFilm;
    bool Store(const Manor::Ecology& Yard,FString& Id,TArray<double>& Values) const;
    bool Accepts(const FString& Id,const TArray<double>& Values,double Through) const;
    void Restore(const Manor::Ecology* Yard,const TArray<double>& Values);

private:
    struct Patch
    {
        Manor::GroundCell Film{};
        TWeakObjectPtr<UStaticMeshComponent> Face;
        TWeakObjectPtr<UMaterialInstanceDynamic> Finish;
        float Painted=-1;
        int32 Driver=INDEX_NONE;
        void Paint();
    };
    TOptional<double> Contact(const ACharacter& Walker,const Manor::Ecology& Yard,unsigned Seed) const;
    TArray<Patch> Plots;
    TWeakObjectPtr<UStaticMeshComponent> Support;
    FString Layout;
    int32 Columns=0;
    int32 Rows=0;
    FIntPoint Size{0,0};
    int64 Cursor=-1;
};
