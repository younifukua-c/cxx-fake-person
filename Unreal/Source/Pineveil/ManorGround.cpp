#include "ManorGround.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/World.h"
#include "GameFramework/Character.h"
#include "GameFramework/CharacterMovementComponent.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Materials/MaterialParameters.h"
#include "Misc/Crc.h"
#include "CollisionQueryParams.h"

namespace
{
const FName FilmParameter(TEXT("SurfaceWetness"));
constexpr int32 MaxSoilFaces=128;
}

// Static N01 architecture only. Never infer shelter from camera cutaways.
// Sample inside the clipped edge panel, ignoring the solid below it.
double FManorGround::OpenSky(const UStaticMeshComponent& Soil,const FBox& Face)
{
    const FCollisionObjectQueryParams Static(ECC_WorldStatic);
    FCollisionQueryParams Query(SCENE_QUERY_STAT(SoilShelter),false);
    Query.AddIgnoredComponent(&Soil);
    int32 Open=0;
    constexpr int32 Samples=3;
    constexpr double RainColumnCm=3000; // Above the highest static N01 shelter.
    for (int32 Y=0;Y<Samples;++Y)
        for (int32 X=0;X<Samples;++X)
        {
            const FVector From(FMath::Lerp(Face.Min.X,Face.Max.X,(X+.5)/Samples),
                FMath::Lerp(Face.Min.Y,Face.Max.Y,(Y+.5)/Samples),Face.Max.Z+1);
            if (!Soil.GetWorld()->LineTraceTestByObjectType(From,From+FVector(0,0,RainColumnCm),Static,Query))
                ++Open;
        }
    return double(Open)/(Samples*Samples);
}

bool FManorGround::Bind(UStaticMeshComponent* Soil,const TArray<UStaticMeshComponent*>& Faces)
{
    if (!Soil || !Soil->IsQueryCollisionEnabled() || !Soil->GetVisibleFlag() || !Soil->GetWorld() ||
        !Soil->GetOwner() || Soil->GetOwner()->Tags.Num()<2 || Faces.IsEmpty() ||
        Faces.Num()>MaxSoilFaces || !Faces[0]) return false;
    const FBox Area=Soil->Bounds.GetBox();
    const FIntPoint Low(FMath::RoundToInt32(Area.Min.X),FMath::RoundToInt32(Area.Min.Y));
    Size={FMath::RoundToInt32(Area.GetSize().X),FMath::RoundToInt32(Area.GetSize().Y)};
    auto* Master=Faces[0]->GetMaterial(0);
    float Value=0;
    if (!Master || !Master->GetScalarParameterValue(FHashedMaterialParameterInfo(FilmParameter),Value)) return false;
    const uint32 Material=FCrc::StrCrc32(*Master->GetPathName());
    int32 Pitch=0;
    for (const auto* Face : Faces)
    {
        if (!Face || Face->GetMaterial(0)!=Master || Face->GetVisibleFlag() ||
            Face->GetCollisionEnabled()!=ECollisionEnabled::NoCollision ||
            Face->GetStaticMesh()!=Soil->GetStaticMesh() || !Face->GetComponentRotation().IsNearlyZero()) return false;
        const FVector Span=Face->Bounds.BoxExtent;
        Pitch=FMath::Max(Pitch,FMath::RoundToInt32(2*FMath::Max(Span.X,Span.Y)));
    }
    if (Pitch<=0 || Size.X<=0 || Size.Y<=0) return false;
    Columns=FMath::DivideAndRoundUp(Size.X,Pitch);
    Rows=FMath::DivideAndRoundUp(Size.Y,Pitch);
    if (int64(Columns)*Rows!=Faces.Num()) return false;
    TArray<Patch> Candidate;
    Candidate.SetNum(Faces.Num());
    for (auto* Face : Faces)
    {
        const FBox Box=Face->Bounds.GetBox();
        const int32 X=FMath::RoundToInt32((Box.Min.X-Low.X)/Pitch);
        const int32 Y=FMath::RoundToInt32((Box.Min.Y-Low.Y)/Pitch);
        if (X<0 || X>=Columns || Y<0 || Y>=Rows) return false;
        const int32 U=Low.X+X*Pitch,V=Low.Y+Y*Pitch;
        auto& Cell=Candidate[Y*Columns+X];
        const FVector Min(U,V,Area.Min.Z);
        const FVector Max(FMath::Min(Low.X+Size.X,U+Pitch),FMath::Min(Low.Y+Size.Y,V+Pitch),Area.Max.Z);
        if (Cell.Face.IsValid() || !Box.Min.Equals(Min,.05) || !Box.Max.Equals(Max,.05)) return false;
        Cell.Face=Face;
        Cell.Film={U,V,Pitch,Material,OpenSky(*Soil,Box),1,0,0};
        Cell.Finish=Face->CreateDynamicMaterialInstance(0);
        if (!Cell.Finish.IsValid()) return false;
    }
    Layout=FString::Printf(TEXT("v1/%s/%s/%d/%d/%d/%d/%d/%d"),*Soil->GetOwner()->Tags[1].ToString(),
        *Master->GetPathName(),Low.X,Low.Y,Size.X,Size.Y,FMath::RoundToInt32(Area.Max.Z),Pitch);
    Plots=MoveTemp(Candidate);
    Support=Soil;
    Soil->SetVisibility(false);
    for (auto* Face : Faces) Face->SetVisibility(true);
    return true;
}

void FManorGround::Patch::Paint()
{
    const float Next=float(Film.Wetness);
    if (Next!=Painted && Finish.IsValid())
    {
        Finish->SetScalarParameterValue(FilmParameter,Next);
        Painted=Next;
    }
}

void FManorGround::Advance(const Manor::Ecology& Yard,unsigned Seed)
{
    if (Plots.IsEmpty() || Cursor==Yard.Through) return;
    for (auto& Cell : Plots)
    {
        if (Cell.Driver!=INDEX_NONE)
        {
            const auto& Same=Plots[Cell.Driver].Film;
            Cell.Film.Through=Same.Through;
            Cell.Film.Wetness=Same.Wetness;
        }
        else if (!Cell.Film.Settle(Seed,Yard.Through))
        {
            UE_LOG(LogTemp,Error,TEXT("N01 soil clock diverged from the yard"));
            return;
        }
        Cell.Paint();
    }
    Cursor=Yard.Through;
}

void FManorGround::SampleFeet(const ACharacter& Player,const ACharacter& Resident,
    const Manor::Ecology& Yard,unsigned Seed)
{
    PlayerFilm=Contact(Player,Yard,Seed);
    ResidentFilm=Contact(Resident,Yard,Seed);
}

TOptional<double> FManorGround::Contact(const ACharacter& Walker,const Manor::Ecology& Yard,unsigned Seed) const
{
    auto* Move=Walker.GetCharacterMovement();
    if (!Support.IsValid() || !Move || Cursor!=Yard.Through || !Move->IsMovingOnGround() ||
        !Move->CurrentFloor.IsWalkableFloor()) return {};
    const auto& Hit=Move->CurrentFloor.HitResult;
    if (Hit.GetComponent()!=Support.Get()) return {};
    const FVector P=Hit.ImpactPoint;
    const auto& First=Plots[0].Film;
    const double U=P.X-First.Xcm,V=P.Y-First.Ycm;
    if (!(U>=0 && U<Size.X && V>=0 && V<Size.Y)) return {};
    const auto& Cell=Plots[int32(V/First.WidthCm)*Columns+int32(U/First.WidthCm)];
    if (!Cell.Face.IsValid() || !Cell.Finish.IsValid() ||
        Cell.Face->GetMaterial(0)!=Cell.Finish.Get() || Cell.Film.Through!=Cursor) return {};
    // A probe cannot settle time, even when used by the development inspector.
    auto Sample=Cell.Film;
    double Amount=0;
    if (!Yard.SurfaceAt(Sample,Seed,P.X,P.Y,First.Material,Amount)) return {};
    return Amount;
}

bool FManorGround::Store(const Manor::Ecology& Yard,FString& Id,TArray<double>& Values) const
{
    if (Plots.IsEmpty()) return true;
    if (Cursor!=Yard.Through || !Support.IsValid()) return false;
    Id=Layout;
    Values.Reset(1+Plots.Num());
    Values.Add(double(Cursor));
    for (const auto& Cell : Plots)
    {
        if (!Cell.Face.IsValid() || !Cell.Finish.IsValid() || Cell.Film.Through!=Cursor) return false;
        Values.Add(Cell.Film.Wetness);
    }
    return Accepts(Id,Values,double(Cursor));
}

bool FManorGround::Accepts(const FString& Id,const TArray<double>& Values,double Through) const
{
    if (Id.IsEmpty()) return Values.IsEmpty();
    if (!Support.IsValid() || Id!=Layout || Through<0 ||
        Values.Num()!=1+Plots.Num() || Values[0]!=Through) return false;
    for (int32 I=1;I<Values.Num();++I)
        if (!(Values[I]>=0 && Values[I]<=1)) return false;
    return true;
}

void FManorGround::Restore(const Manor::Ecology* Yard,const TArray<double>& Values)
{
    PlayerFilm.Reset();
    ResidentFilm.Reset();
    Cursor=Yard ? Yard->Through : -1;
    // Static geometry. Equal exposure and equal saved water can share the
    // minute calculation, never the visible material or an unequal history.
    TArray<int32> Drivers;
    for (int32 I=0;I<Plots.Num();++I)
    {
        auto& Cell=Plots[I];
        Cell.Film.Through=Cursor;
        Cell.Film.Wetness=!Yard ? 0 : Values.IsEmpty() ? Yard->SurfaceWetness : Values[I+1];
        Cell.Driver=INDEX_NONE;
        for (const int32 J : Drivers)
        {
            const auto& Other=Plots[J].Film;
            if (Cell.Film.Throughfall==Other.Throughfall && Cell.Film.Drainage==Other.Drainage &&
                Cell.Film.Wetness==Other.Wetness)
            {
                Cell.Driver=J;
                break;
            }
        }
        if (Cell.Driver==INDEX_NONE) Drivers.Add(I);
        Cell.Paint();
    }
}
