#include "PineveilPlay.h"
#include "ManorSurveySave.h"
#include "ManorService.h"
#include "ManorEcologySave.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/World.h"
#include "GameFramework/Character.h"
#include "GameFramework/CharacterMovementComponent.h"
#include "Kismet/GameplayStatics.h"
#include "CollisionQueryParams.h"
#include "CollisionShape.h"
#include "Misc/CommandLine.h"

namespace
{
constexpr int32 FamilyOnly=1;
constexpr int32 FamilyWithYard=2;
constexpr int32 FamilyWithPen=3;
constexpr int32 FamilyWithReserve=4;
const FName SurveyEdition(TEXT("PV-01.N01.R2"));

bool ValidFacing(const FVector2D& Facing)
{
    return !Facing.ContainsNaN() && FMath::IsNearlyEqual(Facing.SizeSquared(),1.,.001);
}

void PlaceWalker(ACharacter& Pawn,Manor::Walker& Body,const FVector& At,const FVector2D& Facing)
{
    Pawn.ConsumeMovementInputVector();
    Pawn.GetCharacterMovement()->StopMovementImmediately();
    Pawn.SetActorLocation(At,false,nullptr,ETeleportType::TeleportPhysics);
    Body={{float(At.X),float(At.Y)},{float(Facing.X),float(Facing.Y)}};
}
}

void APineveilController::SurveyCheckpoint(bool Read)
{
    using Routine=Manor::Service;
    const FString Name=FParse::Param(FCommandLine::Get(),TEXT("PineveilCheck")) ?
        TEXT("Pineveil_N01_QA") : TEXT("Pineveil_N01_PC");
    FCollisionQueryParams Query;
    Query.bTraceComplex=true;
    Query.AddIgnoredActor(SurveyPawn);
    Query.AddIgnoredActor(SurveyResident);
    const auto SupportedHere=[&](const FVector& At)
    {
        FHitResult Hit;
        if (At.ContainsNaN() || !GetWorld()->LineTraceSingleByChannel(Hit,At,At-FVector(0,0,98),
            ECC_Visibility,Query) || Hit.Distance<85 || !Hit.GetActor()) return false;
        const auto* A=Hit.GetActor();
        if (!(A->ActorHasTag(TEXT("Role.Floor")) || A->ActorHasTag(TEXT("Role.Deck")) ||
              A->ActorHasTag(TEXT("Role.Soil")) || A->ActorHasTag(TEXT("Role.Stair")))) return false;
        // Leave a thin skin for normal floor contact while rejecting a bed,
        // moved seat or closed leaf at the saved body position.
        return !GetWorld()->OverlapBlockingTestByChannel(At,FQuat::Identity,ECC_Pawn,
            FCollisionShape::MakeCapsule(19.9f,84),Query);
    };
    const auto Changed=[&](FName Id)
    {
        return !Fixtures.FindChecked(Id)->GetActorTransform().Equals(AtRest.FindChecked(Id),.01);
    };
    if (!Read)
    {
        if (!SurveyPawn->GetCharacterMovement()->IsMovingOnGround() ||
            !SurveyResident->GetCharacterMovement()->IsMovingOnGround()) return;
        auto* Record=NewObject<UManorSurveySave>();
        Record->Edition=SurveyEdition;
        Record->Position=SurveyPawn->GetActorLocation();
        Record->ResidentPosition=SurveyResident->GetActorLocation();
        if (!SupportedHere(Record->Position) || !SupportedHere(Record->ResidentPosition)) return;
        Record->Facing={Game.Player.Facing.X,Game.Player.Facing.Y};
        Record->ResidentFacing={Game.Father.Facing.X,Game.Father.Facing.Y};
        if (!ResidentRecall.Valid(SurveyTime())) return;
        Record->Requested=ErrandItemId;
        Record->LastSeen={ResidentRecall.Seen.X,ResidentRecall.Seen.Y};
        Record->LastStand={ResidentRecall.Site.Stop.X,ResidentRecall.Site.Stop.Y};
        Record->Witnessed=ResidentRecall.Witnessed;
        Record->AttendUntil=ResidentRecall.AttendUntil;
        Record->QuietUntil=ResidentRecall.QuietUntil;
        Record->bHeld=Game.CanReadPlan();
        Record->bWatching=Game.Watching;
        if (!StoreYard(Record->OutdoorData)) return;
        if (!Crops.Store(Game,Record->CropLayout,Record->CropData)) return;
        if (Yard.IsSet() && !Garden.Store(Yard.GetValue(),Record->SoilLayout,Record->SoilFilm)) return;
        Record->FamilyVersion=Yard.IsSet() ? FamilyWithYard : FamilyOnly;
        if (Yard.IsSet() && !Pen.Id.IsNone())
        {
            if (!Pen.Installed() || !Pen.Stock.Fits(Pen.Capacity(),Yard->Bird.Generation,Yard->EggTaken)) return;
            Record->FamilyVersion=FamilyWithReserve;
            Record->PenId=Pen.Id;
            Record->RackEggs=Pen.Stock.Eggs;
            using Fields=Manor::EcologySave;
            Record->ReserveData.Add(Pen.Stock.Bowl);
            if (Pen.Stock.Reserve.Generation)
            {
                Record->ReserveData.AddUninitialized(Fields::HenFields);
                if (!Fields::WriteHen(Record->ReserveData.GetData()+1,Fields::HenFields,
                    WorldSeed,Game.Day,2,Pen.Stock.Reserve)) return;
            }
        }
        Record->Day=Game.Day;
        Record->Minute=Game.Minute;
        Record->FamilyData.SetNumUninitialized(Routine::StateFields);
        Routine::Write(Game,Record->FamilyData.GetData());
        for (const auto& Pair : Fixtures)
            if (Pair.Key!=PrintId && Pair.Value.IsValid() && Changed(Pair.Key))
                Record->Adjusted.Add(Pair.Key);
        if (!UGameplayStatics::SaveGameToSlot(Record,Name,0))
            UE_LOG(LogTemp,Error,TEXT("N01 save failed"));
        return;
    }
    auto* Record=Cast<UManorSurveySave>(UGameplayStatics::LoadGameFromSlot(Name,0));
    if (!Record || Record->Edition!=SurveyEdition || Record->Position.ContainsNaN() ||
        !ValidFacing(Record->Facing)) return;
    for (FName Id : Record->Adjusted)
        if (Id==PrintId || !Fixtures.Contains(Id)) return;

    Manor::Session Saved;
    Saved.Rest=Routine::Duration[0];
    Saved.Playing=true;
    const bool Legacy=Record->FamilyVersion==0;
    const bool WithReserve=Record->FamilyVersion==FamilyWithReserve;
    const bool WithPen=WithReserve || Record->FamilyVersion==FamilyWithPen;
    const bool WithYard=WithPen || Record->FamilyVersion==FamilyWithYard;
    if (Legacy ? !Record->FamilyData.IsEmpty() : (!WithYard && Record->FamilyVersion!=FamilyOnly)) return;
    const int32 YardCount=WithYard ? int32(Manor::EcologySave::Fields) : 0;
    if (Record->OutdoorData.Num()!=YardCount) return;
    if (!Garden.Accepts(Record->SoilLayout,Record->SoilFilm,
        WithYard ? Record->OutdoorData[Manor::EcologySave::Through] : -1.)) return;
    Manor::PenStock Stored;
    Stored.Eggs=Record->RackEggs;
    if (!WithReserve && !Record->ReserveData.IsEmpty()) return;
    if (Record->FamilyVersion!=FamilyWithPen && Record->ReserveHens!=0) return;
    if (WithPen)
    {
        using Fields=Manor::EcologySave;
        const double Key=Record->OutdoorData[Fields::Seed];
        if (!(Key>=0 && Key<=4294967295.) || Key!=unsigned(Key)) return;
        if (!Pen.Installed() || Record->PenId!=Pen.Id ||
            !Fields::ReadReserve(Record->ReserveData.GetData(),Record->ReserveData.Num(),!WithReserve,
                Record->ReserveHens,unsigned(Key),Record->Day,Stored) ||
            !Stored.Fits(Pen.Capacity(),Record->OutdoorData[Fields::Generation],
                Record->OutdoorData[Fields::Egg])) return;
    }
    else if (!Record->PenId.IsNone() || Stored.Eggs!=0 || Stored.Occupied()) return;
    if (!Legacy && (!ValidFacing(Record->ResidentFacing) || Record->ResidentPosition.ContainsNaN() ||
        !Routine::Read(Saved,Record->Day,Record->Minute,Record->FamilyData.GetData(),Record->FamilyData.Num()))) return;
    Manor::Cultivation Planting;
    const bool WithCrops=!Record->CropLayout.IsEmpty();
    if ((WithCrops && !WithYard) || !Crops.Read(Record->CropLayout,Record->CropData,Saved,Planting) ||
        (Saved.Holding() && (Record->bHeld || Saved.Home.Helping))) return;
    Manor::Recollection Recall;
    auto* Store=ServicePoints[Routine::Store].Get();
    if (!Store || !Store->GetAttachParentActor()) return;
    const auto Shelf=Store->GetActorLocation();
    const auto Front=Store->GetActorForwardVector();
    Recall.Site={{float(Shelf.X),float(Shelf.Y)},{float(Front.X),float(Front.Y)}};
    if (!Record->Requested.IsNone())
    {
        if (Record->Requested!=ErrandItemId || Record->LastSeen.ContainsNaN() ||
            Record->LastStand.ContainsNaN()) return;
        Recall.AttendUntil=Record->AttendUntil;
        Recall.QuietUntil=Record->QuietUntil;
        if (Record->Witnessed!=-1 && !Recall.Witness(
            {float(Record->LastSeen.X),float(Record->LastSeen.Y)},
            {float(Record->LastStand.X),float(Record->LastStand.Y)},Record->Witnessed,true)) return;
        if (!Recall.Valid((Saved.Day-1)*1440.+Saved.Minute)) return;
    }
    // Validate against the recorded furniture positions. A failed load must not
    // move the current occupants or leave an opened door behind.
    TMap<FName,FTransform> Before;
    const auto Rollback=[&]()
    {
        for (const auto& Pair : Before)
            Fixtures.FindChecked(Pair.Key)->SetActorTransform(Pair.Value);
    };
    for (const auto& Pair : Fixtures)
    {
        if (Pair.Key==PrintId) continue;
        const bool Active=Record->Adjusted.Contains(Pair.Key);
        if (Pair.Value.IsValid() && Active==Changed(Pair.Key)) continue;
        if (!Pair.Value.IsValid()) { Rollback(); return; }
        Before.Add(Pair.Key,Pair.Value->GetActorTransform());
        if (!AdjustFixture(Pair.Key,Active,true)) { Rollback(); return; }
    }
    const FVector At=Record->Position;
    FVector Other=Record->ResidentPosition;
    if (Legacy)
    {
        // Single-person saves predate this resident. Leave the player's position intact.
        for (const auto& Station : ServicePoints)
        {
            if (!Station.IsValid()) continue;
            Other=Station->GetActorLocation()+FVector(0,0,90);
            if (FVector::Dist2D(Other,At)>=40 && SupportedHere(Other)) break;
        }
    }
    if (FVector::Dist2D(Other,At)<40 || !SupportedHere(At) || !SupportedHere(Other))
    {
        Rollback();
        return;
    }
    if (!RestoreYard(Saved,Record->OutdoorData))
    {
        Rollback();
        return;
    }
    WalkTo.Reset();
    Game=Saved;
    Crops.Restore(WithCrops,Planting,Game);
    Garden.Restore(Yard.IsSet() ? &Yard.GetValue() : nullptr,Record->SoilFilm);
    Pen.Work.Cancel();
    Pen.Stock=Stored;
    if (!Pen.Id.IsNone()) Pen.Refresh(Yard.IsSet() ? &Yard.GetValue() : nullptr,WorldSeed,true);
    ResidentRecall=Recall;
    NoticeDelay=0;
    CheckingSupply=false;
    ResidentRoute.Cancel();
    ClickRoute.Cancel();
    Game.Watching=!Legacy && Record->bWatching;
    Obscured=0;
    PlaceWalker(*SurveyPawn,Game.Player,At,Record->Facing);
    PlaceWalker(*SurveyResident,Game.Father,Other,Record->ResidentFacing);
    Focus={At.X,At.Y};
    Game.Dishes.Items[Manor::Storage::Plan].Place=Record->bHeld?Manor::BowlPlace::Held:Manor::BowlPlace::Shelf;
    Paper->SetCollisionEnabled(Record->bHeld?ECollisionEnabled::NoCollision:ECollisionEnabled::QueryOnly);
    if (!Record->bHeld) Paper->GetOwner()->SetActorTransform(AtRest.FindChecked(PrintId));
    SurveyPose();
    if (Yard.IsSet()) Crops.Update(Game,Yard.GetValue());
    if (Game.Home.Helping && !Routine::CareContact(Game,SurveyStation(),SurveyVisible && SurveySight(0)))
        Game.Home.CancelCare();
    if (Game.Watching && SurveyVisible)
        Focus={Other.X,Other.Y};
    if (Record->bHeld) ShowPlan();
    Aim(0);
    SurveyView();
}
