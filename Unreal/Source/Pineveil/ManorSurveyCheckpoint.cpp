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
constexpr int32 WithFocus=3;
const FName SurveyEdition(TEXT("PV-01.N01.R2"));

// Also check the previous slot on an explicit save. A fresh single-resident
// session has no in-memory HousemateId to warn that a second identity is missing.
bool CompatibleHousehold(const UManorSurveySave* Record,FName HousemateId,const FManorCarry& Carry)
{
    if (!Record || Record->Edition!=SurveyEdition || !Carry.Compatible(*Record) || Record->FamilyVersion<0 ||
        Record->FamilyVersion>FamilyWithReserve || Record->HouseholdVersion<0 ||
        Record->HouseholdVersion>WithFocus || (!Record->FamilyVersion && Record->HouseholdVersion) ||
        (Record->bWatchingOther && !Record->bWatching)) return false;
    if (Record->HouseholdVersion<WithFocus && (Record->bWatchingOther ||
        Record->OtherAttendUntil!=0 || Record->OtherQuietUntil!=0)) return false;
    if (Record->HouseholdVersion<2)
        return Record->OtherId.IsNone() && Record->OtherData.IsEmpty() && Record->OtherWitnessed==-1;
    return !HousemateId.IsNone() && Record->OtherId==HousemateId &&
        Record->OtherData.Num()==Manor::ResidentShift::Fields;
}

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
    if (Read) Carry.IgnoreCurrent(Query);
    auto* Companion=Housemate.Get();
    if (Companion) Query.AddIgnoredActor(Companion);
    else if (!HousemateId.IsNone()) return; // never overwrite a missing resident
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
#if !UE_BUILD_SHIPPING
    // Sample the live components after success, not the values from the save.
    // Two isolated processes can then be compared without logging personal saves.
    const auto ReportCheckpoint=[&]()
    {
        if (!ManualQA) return;
        TArray<FString> Adjusted;
        for (const auto& Pair : Fixtures)
            if (Pair.Key!=PrintId && Pair.Value.IsValid() && Changed(Pair.Key))
                Adjusted.Add(Pair.Key.ToString());
        Adjusted.Sort();
        if (const auto* Held=Carry.HeldActor(Game))
            UE_LOG(LogTemp,Display,TEXT("PINEVEIL N01 hand=%s slot=%d at=(%s)"),
                *Held->Tags[1].ToString(),Game.Dishes.Held(),*Held->GetActorLocation().ToString());
        UE_LOG(LogTemp,Display,TEXT("PINEVEIL N01 checkpoint=%s edition=%s day=%d minute=%.6f player=(%s) resident=(%s) sheet=%d adjusted=[%s]"),
            Read?TEXT("restored"):TEXT("saved"),*SurveyEdition.ToString(),Game.Day,Game.Minute,
            *SurveyPawn->GetNavAgentLocation().ToString(),*SurveyResident->GetNavAgentLocation().ToString(),
            int32(Game.CanReadPlan()),*FString::Join(Adjusted,TEXT(",")));
        const TCHAR* Target=!Game.Watching ? TEXT("none") :
            (WatchTarget.Get()==SurveyResident.Get() ? TEXT("primary") : TEXT("other"));
        const FString Feet=Companion ? Companion->GetNavAgentLocation().ToString() : TEXT("-");
        UE_LOG(LogTemp,Display,TEXT("PINEVEIL N01 focus=%s visible=%d otherId=%s otherFeet=(%s) primaryCall=(%.6f,%.6f) otherCall=(%.6f,%.6f)"),
            Target,int32(VisibleWatch()!=nullptr),*HousemateId.ToString(),*Feet,
            ResidentRecall.AttendUntil,ResidentRecall.QuietUntil,HousemateRecall.AttendUntil,HousemateRecall.QuietUntil);
    };
    if (ManualQA)
        UE_LOG(LogTemp,Display,TEXT("PINEVEIL N01 request=%s"),Read?TEXT("read"):TEXT("write"));
#endif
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
        if (Game.Watching && (!WatchTarget.IsValid() ||
            (WatchTarget.Get()!=SurveyResident.Get() && WatchTarget.Get()!=Companion))) return;
        Record->HouseholdVersion=Companion ? WithFocus : 1;
        Record->PlayerSoiled=Game.Home.Player.HandsSoiled;
        Record->ResidentSoiled=Game.Home.Resident.HandsSoiled;
        if (Companion)
        {
            const auto At=Companion->GetActorLocation();
            Record->OtherFacing={HousemateBody.Facing.X,HousemateBody.Facing.Y};
            if (!Companion->GetCharacterMovement()->IsMovingOnGround() || !SupportedHere(At) ||
                FVector::Dist2D(Record->Position,At)<40 || FVector::Dist2D(Record->ResidentPosition,At)<40 ||
                !ValidFacing(Record->OtherFacing) || !HousemateRecall.Valid(SurveyTime())) return;
            Record->OtherId=HousemateId;
            Record->OtherPosition=At;
            Record->OtherData.SetNumUninitialized(Manor::ResidentShift::Fields);
            HousemateShift.Write(Record->OtherData.GetData());
            Record->OtherWitnessed=HousemateRecall.Witnessed;
            Record->OtherAttendUntil=HousemateRecall.AttendUntil;
            Record->OtherQuietUntil=HousemateRecall.QuietUntil;
            Record->bWatchingOther=Game.Watching && WatchTarget.Get()==Companion;
            Record->OtherSeen={HousemateRecall.Seen.X,HousemateRecall.Seen.Y};
            Record->OtherStand={HousemateRecall.Site.Stop.X,HousemateRecall.Site.Stop.Y};
        }
        Record->bHeld=Game.CanReadPlan();
        if (!Carry.Store(Game,*SurveyPawn,*Record)) return;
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
        if (UGameplayStatics::DoesSaveGameExist(Name,0) &&
            !CompatibleHousehold(Cast<UManorSurveySave>(UGameplayStatics::LoadGameFromSlot(Name,0)),HousemateId,Carry))
        {
            UE_LOG(LogTemp,Warning,TEXT("N01 preserved incompatible household slot"));
            return;
        }
        if (!UGameplayStatics::SaveGameToSlot(Record,Name,0))
        {
            UE_LOG(LogTemp,Error,TEXT("N01 save failed"));
            return;
        }
#if !UE_BUILD_SHIPPING
        ReportCheckpoint();
#endif
        return;
    }
    const bool Returning=PendingSlot!=nullptr;
    auto* Record=Returning ? PendingSlot.Get() : Cast<UManorSurveySave>(UGameplayStatics::LoadGameFromSlot(Name,0));
    if (!CompatibleHousehold(Record,HousemateId,Carry) || Record->Position.ContainsNaN() ||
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
    const bool OldYard=WithYard && Record->OutdoorData.Num()==Manor::EcologySave::LegacyFields;
    if (!OldYard && Record->OutdoorData.Num()!=YardCount) return;
    if (WithYard && !OldYard && !WithPen && Record->OutdoorData[Manor::EcologySave::Phase]!=0) return;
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
    Manor::Recollection SecondMemory;
    SecondMemory.Site=Recall.Site; // usual cupboard, never another resident's sighting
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
    const bool Two=Record->HouseholdVersion>=2;
    Saved.Home.Player.HandsSoiled=Record->PlayerSoiled;
    Saved.Home.Resident.HandsSoiled=Record->ResidentSoiled;
    Manor::ResidentShift Second;
    Second.ServedDay=Saved.Day;
    FVector Start=FVector::ZeroVector;
    FVector2D Facing(0,-1);
    if (Two)
    {
        if (!Companion || Record->Requested!=ErrandItemId ||
            !ValidFacing(Record->OtherFacing) || Record->OtherPosition.ContainsNaN() ||
            Record->OtherSeen.ContainsNaN() || Record->OtherStand.ContainsNaN() ||
            !Second.Read(Record->OtherData.GetData(),Record->OtherData.Num(),Saved)) return;
        Start=Record->OtherPosition;
        Facing=Record->OtherFacing;
        if (Record->OtherWitnessed!=-1 && !SecondMemory.Witness(
            {float(Record->OtherSeen.X),float(Record->OtherSeen.Y)},
            {float(Record->OtherStand.X),float(Record->OtherStand.Y)},Record->OtherWitnessed,true)) return;
        SecondMemory.AttendUntil=Record->OtherAttendUntil;
        SecondMemory.QuietUntil=Record->OtherQuietUntil;
        if (!SecondMemory.Valid((Saved.Day-1)*1440.+Saved.Minute)) return;
    }
    else
    {
        if (Companion)
        {
            Start=HousemateStart.GetLocation();
            const auto Initial=HousemateStart.GetRotation().GetForwardVector().GetSafeNormal2D();
            Facing={Initial.X,Initial.Y};
            if (!ValidFacing(Facing)) return;
        }
    }
    if (!Returning && Carry.BeginRegrip(*Record,*SurveyPawn,Game))
    {
        PendingSlot=Record;
        WalkTo.Reset();
        return;
    }
    // Validate against the recorded furniture positions. A failed load must not
    // move the current occupants or leave an opened door behind.
    TMap<FName,FTransform> Before;
    TArray<FManorPlacement> Prior;
    const auto Rollback=[&]()
    {
        Carry.Rollback(Prior);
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
            if (FVector::Dist2D(Other,At)>=40 && (!Companion || FVector::Dist2D(Other,Start)>=40)
                && SupportedHere(Other)) break;
        }
    }
    if (FVector::Dist2D(Other,At)<40 || !SupportedHere(At) || !SupportedHere(Other) ||
        (Companion && (FVector::Dist2D(Other,Start)<40 || FVector::Dist2D(At,Start)<40 || !SupportedHere(Start))))
    {
        Rollback();
        return;
    }
    TArray<ACharacter*> Occupants={SurveyPawn.Get(),SurveyResident.Get()};
    TArray<FVector> People={At,Other};
    if (Companion) { Occupants.Add(Companion); People.Add(Start); }
    if (!Carry.Restore(*Record,Saved,*SurveyPawn,Occupants,People,Prior) ||
        !RestoreYard(Saved,Record->OutdoorData))
    {
        Rollback();
        return;
    }
    WalkTo.Reset();
    Game=Saved;
    // A pending approach is not a toilet or rinse. Only completed effects
    // persist. Re-evaluate occupancy and the new physical contact after load.
    EndWash(false);
    ResidentWashBlocked=HousemateWashBlocked=false;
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
    WatchTarget=Game.Watching ? (Record->bWatchingOther ? Companion : SurveyResident.Get()) : nullptr;
    Obscured=0;
    PlaceWalker(*SurveyPawn,Game.Player,At,Record->Facing);
    PlaceWalker(*SurveyResident,Game.Father,Other,Record->ResidentFacing);
    if (Companion)
    {
        HousemateShift=Second;
        HousemateRecall=SecondMemory;
        HousemateRoute.Cancel();
        HousemateDelay=0;
        CheckingOther=false;
        PlaceWalker(*Companion,HousemateBody,Start,Facing);
        Companion->SetActorRotation(FVector(Facing.X,Facing.Y,0).Rotation());
    }
    PlayerMotion={};
    ResidentMotion={};
    HousemateMotion={};
    Focus={At.X,At.Y};
    Game.Dishes.Items[Manor::Storage::Plan].Place=Record->bHeld?Manor::BowlPlace::Held:Manor::BowlPlace::Shelf;
    Paper->SetCollisionEnabled(Record->bHeld?ECollisionEnabled::NoCollision:ECollisionEnabled::QueryOnly);
    if (!Record->bHeld) Paper->GetOwner()->SetActorTransform(AtRest.FindChecked(PrintId));
    SurveyPose();
    Carry.Resume(*SurveyPawn);
    if (Yard.IsSet()) Crops.Update(Game,Yard.GetValue());
    if (Game.Home.Helping && !Routine::CareContact(Game,SurveyStation(*SurveyResident),SurveyVisible && SurveySight(0)))
        Game.Home.CancelCare();
    if (const auto* Watched=VisibleWatch())
    {
        const auto Center=Watched->GetActorLocation();
        Focus={Center.X,Center.Y};
    }
    Aim(0);
    SurveyView();
#if !UE_BUILD_SHIPPING
    ReportCheckpoint();
#endif
}
