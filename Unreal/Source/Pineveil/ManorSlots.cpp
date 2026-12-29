#include "PineveilPlay.h"
#include "ManorEcologySave.h"
#include "Kismet/GameplayStatics.h"
#include "Misc/CommandLine.h"
#include "Misc/Crc.h"
#include "Misc/Guid.h"

namespace
{
// Dusk keeps its v10 float payload intact. The outer header never reaches
// the legacy dish/cleaning migrations in Session::Restore.
constexpr uint32 DuskEnvelope[]={0x50564459u,1,Manor::Session::Fields,Manor::EcologySave::Fields};
constexpr uint32 OldDuskEnvelope[]={0x50564459u,1,Manor::Session::Fields,Manor::EcologySave::LegacyFields};
constexpr int32 OldYardBytes=Manor::EcologySave::LegacyFields*sizeof(double);
constexpr int32 YardBytes=Manor::EcologySave::Fields*sizeof(double);
constexpr int32 HeaderBytes=sizeof(DuskEnvelope);
}

void APineveilController::BeginYard()
{
    // A new playthrough gets its own seed, independent of character draws.
    WorldSeed=FParse::Param(FCommandLine::Get(),TEXT("PineveilCheck")) ? 19u : FGuid::NewGuid().A;
    Yard.Emplace(Game,WorldSeed);
}

void APineveilController::SettleYard()
{
    // Both adapters have already advanced the one session clock. The yard
    // consumes whole minutes exactly once, including any midnight crossing.
    const bool Other=InSurvey() && !Pen.Id.IsNone() && Pen.Stock.Occupied();
    if (Yard.IsSet() && !Yard->AdvanceTo(Game,WorldSeed,
        Other ? &Pen.Stock.Reserve : nullptr,Other ? &Pen.Stock.Bowl : nullptr,
        InSurvey() ? Crops.Active() : nullptr))
        UE_LOG(LogTemp,Error,TEXT("Outdoor time mismatch at day %d minute %.3f"),Game.Day,Game.Minute);
    else if (InSurvey() && Yard.IsSet()) Garden.Advance(Yard.GetValue(),WorldSeed);
}

bool APineveilController::StoreYard(TArray<double>& Values) const
{
    Values.Reset();
    if (!Yard.IsSet()) return true;
    if (Yard->Nest.Phase!=Manor::EggPhase::Empty && (!InSurvey() || Pen.Id.IsNone())) return false;
    Values.SetNumUninitialized(Manor::EcologySave::Fields);
    return Manor::EcologySave::Store(Values.GetData(),Values.Num(),Game,WorldSeed,Yard.GetValue());
}

bool APineveilController::RestoreYard(const Manor::Session& Saved,const TArray<double>& Values)
{
    if (Values.IsEmpty())
    {
        Yard.Reset();
        WorldSeed=0;
        return true;
    }
    unsigned Seed=0;
    Manor::Ecology Candidate(Saved,Seed);
    if (!Manor::EcologySave::Restore(Values.GetData(),Values.Num(),Saved,Seed,Candidate)) return false;
    Yard.Emplace(Candidate);
    WorldSeed=Seed;
    return true;
}

bool APineveilController::SlotPayload(TArray<uint8>& Bytes) const
{
    if (!Game.Playing) return false;
    TArray<double> Values;
    if (!StoreYard(Values)) return false;
    float Fields[Manor::Session::Fields];
    Game.Store(Fields);
    Bytes.Reset();
    if (Yard.IsSet()) Bytes.Append(reinterpret_cast<const uint8*>(DuskEnvelope),HeaderBytes);
    Bytes.Append(reinterpret_cast<const uint8*>(Fields),sizeof(Fields));
    if (Yard.IsSet()) Bytes.Append(reinterpret_cast<const uint8*>(Values.GetData()),YardBytes);
    return true;
}

bool APineveilController::WriteSlot()
{
    TArray<uint8> Bytes;
    if (!SlotPayload(Bytes)) return false;
    const uint32 Crc=FCrc::MemCrc32(Bytes.GetData(),Bytes.Num());
    Bytes.Append(reinterpret_cast<const uint8*>(&Crc),sizeof(Crc));
    if (!UGameplayStatics::SaveDataToSlot(Bytes,Slot(),0)) return false;
    CanResume=true;
    return true;
}

bool APineveilController::ReadSlot()
{
    TArray<uint8> Bytes;
    float Fields[Manor::Session::Fields];
    uint32 Crc;
    if (!UGameplayStatics::LoadDataFromSlot(Bytes,Slot(),0)) return false;
    const int32 Payload=Bytes.Num()-int32(sizeof(Crc));
    if (Payload<int32(sizeof(uint32))) return false;
    const bool Extended=FMemory::Memcmp(Bytes.GetData(),DuskEnvelope,sizeof(uint32))==0;
    const bool Old=Extended && Payload==HeaderBytes+int32(sizeof(Fields))+OldYardBytes &&
        FMemory::Memcmp(Bytes.GetData(),OldDuskEnvelope,HeaderBytes)==0;
    if (Extended && !Old && (Payload!=HeaderBytes+int32(sizeof(Fields))+YardBytes ||
        FMemory::Memcmp(Bytes.GetData(),DuskEnvelope,HeaderBytes)!=0)) return false;
    const int32 Size=Extended ? int32(sizeof(Fields)) : Payload;
    if (Size!=int32(sizeof(Fields)) && Size!=Manor::Session::DigestFields*int32(sizeof(float)) &&
        Size!=Manor::Session::PlanFields*int32(sizeof(float)) &&
        Size!=Manor::Session::SettingFields*int32(sizeof(float)) &&
        Size!=Manor::Session::CrockeryFields*int32(sizeof(float)) &&
        Size!=Manor::Session::RoomFields*int32(sizeof(float)) &&
        Size!=Manor::Session::HygieneFields*int32(sizeof(float)) &&
        Size!=Manor::Session::FamilyFields*int32(sizeof(float)) &&
        Size!=Manor::Session::LegacyFields*int32(sizeof(float))) return false;
    FMemory::Memcpy(&Crc,Bytes.GetData()+Payload,sizeof(Crc));
    if (Crc!=FCrc::MemCrc32(Bytes.GetData(),Payload)) return false;
    const uint8* Core=Bytes.GetData()+(Extended?HeaderBytes:0);
    FMemory::Memcpy(Fields,Core,Size);
    Manor::Session Saved=Game;
    if (!Saved.Restore(Fields,Size/int32(sizeof(float)))) return false;
    TArray<double> Values;
    if (Extended)
    {
        Values.SetNumUninitialized(Old ? Manor::EcologySave::LegacyFields : int32(Manor::EcologySave::Fields));
        FMemory::Memcpy(Values.GetData(),Core+Size,Old ? OldYardBytes : YardBytes);
        if (!Old && Values[Manor::EcologySave::Phase]!=0) return false; // Dusk has no bound pen.
    }
    if (!RestoreYard(Saved,Values)) return false;
    Game=Saved;
    Suspended=false;
    ResetLens();
    Focus={Game.Player.Feet.X,Game.Player.Feet.Y};
    OnStick=false;
    return true;
}
