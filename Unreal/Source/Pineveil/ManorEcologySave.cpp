#include "ManorEcologySave.h"
#include "ManorSession.h"
#include "ManorPen.h"

namespace Manor
{
namespace FarmArchive
{
static bool Within(double Value,double Maximum)
{
    return Value>=0 && Value<=Maximum;
}
static bool Whole(double Value,int Maximum)
{
    return Within(Value,Maximum) && Value==int(Value);
}
}

bool EcologySave::ReadHen(const double* V,int Count,unsigned SavedSeed,int Day,int Limit,Hen& Out)
{
    using namespace FarmArchive;
    if (!V || Count!=HenFields || Day<1) return false;
    if (!Whole(V[0],Limit) || V[0]<1 || !Whole(V[Meal-Generation],Day) ||
        !Whole(V[Death-Generation],Day) || !Whole(V[Cleared-Generation],Day) || !Whole(V[Cause-Generation],int(HenLoss::Age)) ||
        !Within(V[Hunger-Generation],100) || !Within(V[Thirst-Generation],100) || !Within(V[Health-Generation],100) ||
        !Within(V[Illness-Generation],100) || !Within(V[Cold-Generation],1) || !Within(V[Heat-Generation],1) || !Within(V[Damage-Generation],100))
        return false;
    // The lifespan and retirement age are deterministic properties of the
    // occupant, not additional independent mutable values in a save.
    Hen H=Hen::Arrive(SavedSeed,int(V[0]));
    if (!Whole(V[Age-Generation],H.LifespanDays) || V[Age-Generation]<H.AgeDays || V[Age-Generation]-H.AgeDays>Day-1)
        return false;
    const bool Lost=V[Health-Generation]==0;
    // Only old age can advance the counter in the terminal midnight round.
    const int LastAgeDay=int(V[Death-Generation])-(V[Cause-Generation]==int(HenLoss::Age)?0:1);
    if ((Lost && V[Age-Generation]-H.AgeDays>LastAgeDay) ||
        Lost!=(V[Death-Generation]>0) || Lost!=(V[Cause-Generation]>0) ||
        (V[Cleared-Generation] && (!Lost || V[Cleared-Generation]<V[Death-Generation])) || (Lost && V[Meal-Generation]>V[Death-Generation]) ||
        (V[Age-Generation]==H.LifespanDays)!=(V[Cause-Generation]==int(HenLoss::Age))) return false;
    H.AgeDays=int(V[Age-Generation]);
    H.Hunger=V[Hunger-Generation];
    H.Thirst=V[Thirst-Generation];
    H.Health=V[Health-Generation];
    H.Illness=V[Illness-Generation];
    H.Cold=V[Cold-Generation];
    H.Heat=V[Heat-Generation];
    H.Damage=V[Damage-Generation];
    H.LastMeal=int(V[Meal-Generation]);
    H.Died=int(V[Death-Generation]);
    H.Cleared=int(V[Cleared-Generation]);
    H.Cause=HenLoss(int(V[Cause-Generation]));
    Out=H;
    return true;
}

bool EcologySave::WriteHen(double* V,int Count,unsigned SavedSeed,int Day,int Limit,const Hen& H)
{
    if (!V || Count!=HenFields) return false;
    const double Data[]={double(H.Generation),double(H.AgeDays),H.Hunger,H.Thirst,H.Health,
        H.Illness,H.Cold,H.Heat,H.Damage,double(H.LastMeal),double(H.Died),double(H.Cleared),double(int(H.Cause))};
    static_assert(sizeof(Data)/sizeof(double)==HenFields);
    Hen Check{};
    if (!ReadHen(Data,Count,SavedSeed,Day,Limit,Check) ||
        H.LifespanDays!=Check.LifespanDays || H.LastLayDays!=Check.LastLayDays) return false;
    for (int I=0; I<Count; ++I) V[I]=Data[I];
    return true;
}

bool EcologySave::ReadReserve(const double* V,int Count,bool Legacy,int Balance,
    unsigned SavedSeed,int Day,PenStock& Out)
{
    if (Day<1) return false;
    Hen Candidate{};
    double Water=0;
    if (Legacy)
    {
        if (Count!=0 || (Balance!=0 && Balance!=1)) return false;
        if (Balance==1) Candidate=Hen::Arrive(SavedSeed,2);
    }
    else
    {
        if (Balance || !V || (Count!=1 && Count!=1+HenFields) ||
            !FarmArchive::Within(V[0],PenStock::CapacityLitres)) return false;
        Water=V[0];
        if (Count>1 && (!ReadHen(V+1,HenFields,SavedSeed,Day,2,Candidate) ||
            Candidate.Generation!=2)) return false;
    }
    Out.Reserve=Candidate;
    Out.Bowl=Water;
    return true;
}

bool EcologySave::Restore(const double* V,int Count,const Session& Clock,unsigned& WorldSeed,Ecology& Yard)
{
    using namespace FarmArchive;
    const bool Old=Count==LegacyFields;
    if (!V || (!Old && Count!=Fields) || V[Schema]!=(Old ? 1 : Version) || Clock.Day<1 ||
        !(Clock.Minute>=0 && Clock.Minute<1440) || !Within(V[Seed],4294967295.) ||
        V[Seed]!=unsigned(V[Seed])) return false;
    const unsigned SavedSeed=unsigned(V[Seed]);
    Ecology Next(Clock,SavedSeed);
    const int Day=Clock.Day;
    if (V[Through]!=double(Next.Through) || !Within(V[Surface],1) ||
        !Within(V[Tank],Ecology::CisternCapacity) || !Within(V[Tub],Ecology::TroughCapacity) ||
        !Within(V[Grain],Ecology::GrainCapacity) || !Whole(V[Valve],1) ||
        (V[Valve] && (!V[Tank] || V[Tub]>=Ecology::TroughCapacity)) ||
        !Whole(V[Cut],Day) || !Whole(V[Egg],Day) || !Whole(V[Charges],3)) return false;
    if (!Within(V[TomatoWater],100) || !Within(V[TomatoGrowth],100) || !Within(V[TomatoChill],1) ||
        !Within(V[GreensWater],100) || !Within(V[GreensGrowth],100) || !Within(V[GreensChill],1))
        return false;
    if (!ReadHen(V+Generation,HenFields,SavedSeed,Day,Day,Next.Bird)) return false;
    Next.SurfaceWetness=V[Surface];
    Next.Cistern=V[Tank];
    Next.Trough=V[Tub];
    Next.Grain=V[Grain];
    Next.Valve=V[Valve]!=0;
    Next.Harvested=int(V[Cut]);
    Next.EggTaken=int(V[Egg]);
    // A v1 meal is not evidence of a laid egg or a pending lay.
    if (!Old)
    {
        if (!Whole(V[NestDay],Day) || !Whole(V[Layer],Next.Bird.Generation) ||
            !Whole(V[Phase],int(EggPhase::Lost))) return false;
        Next.Nest={int(V[NestDay]),int(V[Layer]),EggPhase(int(V[Phase]))};
        const auto& Slot=Next.Nest;
        const bool Empty=Slot.Phase==EggPhase::Empty;
        if (Empty!=(Slot.Day==0) || Empty!=(Slot.Layer==0)) return false;
        if (!Empty && ((Slot.Phase==EggPhase::Taken)!=(Next.EggTaken>=Slot.Day) ||
            (Slot.Layer==Next.Bird.Generation && Next.Bird.LastMeal<Slot.Day))) return false;
        if (Slot.Phase==EggPhase::Pending && (Slot.Day!=Day || Slot.Layer!=Next.Bird.Generation ||
            !Next.Bird.Alive() || Next.Trough>0)) return false;
    }
    Next.CanCharges=int(V[Charges]);
    Next.Tomatoes={V[TomatoWater],V[TomatoGrowth],V[TomatoChill]};
    Next.Greens={V[GreensWater],V[GreensGrowth],V[GreensChill]};
    WorldSeed=SavedSeed;
    Yard=Next;
    return true;
}

bool EcologySave::Store(double* Out,int Count,const Session& Clock,unsigned WorldSeed,const Ecology& Yard)
{
    if (!Out || Count!=Fields) return false;
    const Hen& H=Yard.Bird;
    const OutdoorBed& A=Yard.Tomatoes;
    const OutdoorBed& B=Yard.Greens;
    double V[Fields]={
        Version,double(WorldSeed),double(Yard.Through),Yard.SurfaceWetness,Yard.Cistern,Yard.Trough,
        Yard.Grain,double(Yard.Valve),double(Yard.Harvested),double(Yard.EggTaken),double(Yard.CanCharges),
        A.Moisture,A.Growth,A.Chill,B.Moisture,B.Growth,B.Chill
    };
    if (!WriteHen(V+Generation,HenFields,WorldSeed,Clock.Day,Clock.Day,H)) return false;
    V[NestDay]=Yard.Nest.Day;
    V[Layer]=Yard.Nest.Layer;
    V[Phase]=int(Yard.Nest.Phase);
    Ecology Check=Yard;
    unsigned CheckSeed=0;
    if (!Restore(V,Count,Clock,CheckSeed,Check) || H.LifespanDays!=Check.Bird.LifespanDays ||
        H.LastLayDays!=Check.Bird.LastLayDays) return false;
    for (int I=0; I<Fields; ++I) Out[I]=V[I];
    return true;
}
}
