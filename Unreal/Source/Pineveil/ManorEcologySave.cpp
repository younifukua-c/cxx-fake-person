#include "ManorEcologySave.h"
#include "ManorSession.h"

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

bool EcologySave::Restore(const double* V,int Count,const Session& Clock,unsigned& WorldSeed,Ecology& Yard)
{
    using namespace FarmArchive;
    if (!V || Count!=Fields || V[Schema]!=Version || Clock.Day<1 ||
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
    if (!Whole(V[Generation],Day) || V[Generation]<1 || !Whole(V[Meal],Day) ||
        !Whole(V[Death],Day) || !Whole(V[Cleared],Day) || !Whole(V[Cause],int(HenLoss::Age)) ||
        !Within(V[Hunger],100) || !Within(V[Thirst],100) || !Within(V[Health],100) ||
        !Within(V[Illness],100) || !Within(V[Cold],1) || !Within(V[Heat],1) || !Within(V[Damage],100))
        return false;
    // The lifespan and retirement age are deterministic properties of the
    // occupant, not additional independent mutable values in a save.
    Hen H=Hen::Arrive(SavedSeed,int(V[Generation]));
    if (!Whole(V[Age],H.LifespanDays) || V[Age]<H.AgeDays || V[Age]-H.AgeDays>Day-1)
        return false;
    const bool Lost=V[Health]==0;
    if (Lost!=(V[Death]>0) || Lost!=(V[Cause]>0) ||
        (V[Cleared] && (!Lost || V[Cleared]<V[Death])) || (Lost && V[Meal]>V[Death]) ||
        (V[Age]==H.LifespanDays)!=(V[Cause]==int(HenLoss::Age))) return false;
    H.AgeDays=int(V[Age]);
    H.Hunger=V[Hunger];
    H.Thirst=V[Thirst];
    H.Health=V[Health];
    H.Illness=V[Illness];
    H.Cold=V[Cold];
    H.Heat=V[Heat];
    H.Damage=V[Damage];
    H.LastMeal=int(V[Meal]);
    H.Died=int(V[Death]);
    H.Cleared=int(V[Cleared]);
    H.Cause=HenLoss(int(V[Cause]));
    Next.Bird=H;
    Next.SurfaceWetness=V[Surface];
    Next.Cistern=V[Tank];
    Next.Trough=V[Tub];
    Next.Grain=V[Grain];
    Next.Valve=V[Valve]!=0;
    Next.Harvested=int(V[Cut]);
    Next.EggTaken=int(V[Egg]);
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
    const double V[]={
        Version,double(WorldSeed),double(Yard.Through),Yard.SurfaceWetness,Yard.Cistern,Yard.Trough,
        Yard.Grain,double(Yard.Valve),double(Yard.Harvested),double(Yard.EggTaken),double(Yard.CanCharges),
        A.Moisture,A.Growth,A.Chill,B.Moisture,B.Growth,B.Chill,double(H.Generation),double(H.AgeDays),
        H.Hunger,H.Thirst,H.Health,H.Illness,H.Cold,H.Heat,H.Damage,
        double(H.LastMeal),double(H.Died),double(H.Cleared),double(int(H.Cause))
    };
    static_assert(sizeof(V)/sizeof(double)==Fields);
    Ecology Check=Yard;
    unsigned CheckSeed=0;
    if (!Restore(V,Count,Clock,CheckSeed,Check) || H.LifespanDays!=Check.Bird.LifespanDays ||
        H.LastLayDays!=Check.Bird.LastLayDays) return false;
    for (int I=0; I<Fields; ++I) Out[I]=V[I];
    return true;
}
}
