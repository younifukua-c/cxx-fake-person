#include "ManorFamily.h"
#if !defined(__clang__)
#include <cmath>
#endif

namespace Manor
{
namespace
{
double Points(double N) { return N<0 ? 0 : (N>100 ? 100 : N); }
bool Counter(float N,int Limit) { return N>=0 && N<=Limit && N==int(N); }
constexpr double PortionGain=18, DrinkGain=24;

// Same continuous absorption as body-needs.js. Small substeps must not
// round away a sip. Use the system math library in both rule probes.
double Absorb(double& Pending,double Time)
{
    if (Pending<=0) return 0;
#if defined(__clang__)
    const double Amount=-Pending*__builtin_expm1(-Time);
#else
    const double Amount=-Pending*std::expm1(-Time);
#endif
    Pending-=Amount;
    return Amount;
}
}

void Needs::Tick(double Minutes,bool Working,bool Resting,bool Asleep,bool QuietBreak)
{
    // Base daily costs and awake/sleep rates from the prototype. Physical
    // load is paid only while doing work, not for being assigned an errand.
    const double FoodRate=42./1440+(Working?.012:0);
    const double WaterRate=46./1440+(Working?.026:0);
    // Count only the time actually spent below the existing threshold.
    // A longer frame crossing it must not halve recovery retroactively.
    constexpr double Low=25;
    double RecoveryMinutes=Minutes;
    if (!Working && (Full-Minutes*FoodRate<Low || Water-Minutes*WaterRate<Low))
    {
        const double Fed=(Full-Low)/FoodRate;
        const double Hydrated=(Water-Low)/WaterRate;
        const double Both=Fed<Hydrated ? Fed : Hydrated;
        RecoveryMinutes=.5*(Minutes+(Both>0 ? Both : 0));
    }
    Full=Points(Full-Minutes*FoodRate);
    Water=Points(Water-Minutes*WaterRate);
    // A deliberate pause arrests the rise but does not repay sleep debt.
    Sleepiness=Points(Sleepiness+Minutes*(Asleep?-.205:QuietBreak?0.:.072));
    Bladder=Points(Bladder+Absorb(LiquidLoad,Minutes/44)+Minutes*(.075+.072*Water/100)*(Asleep?.48:1));
    Bowel=Points(Bowel+Absorb(FoodLoad,Minutes/178)+Minutes*(.022+.015*Full/100));
    const double Rate=Asleep?.19:Resting?.13:.012;
    Fatigue=Points(Fatigue+(Working ? Minutes*.113 : -Rate*RecoveryMinutes));
}

double ResidentDay::NextChange(double Minute)
{
    constexpr double Times[]={Rise,Breakfast,BreakfastEnd,Lunch,Nap,Wake,LunchEnd,
        Afternoon,Supper,Evening,SupperEnd,Bedtime};
    for (double At : Times) if (At>Minute) return At;
    return 1440;
}

void Family::Plan(int Day,double Minute,bool ToiletFree)
{
    Choose(*this,Day,Minute,ToiletFree);
}

void ResidentDay::Choose(const Family& House,int Day,double Minute,bool ToiletFree)
{
    const int Portions=House.Portions, Drinks=House.Drinks;
    const int Due=Minute>=Breakfast && Minute<BreakfastEnd ? 1 :
        Minute>=Lunch && Minute<LunchEnd ? 2 : Minute>=Supper && Minute<SupperEnd ? 4 : 0;
    // An unreachable table is not a meal. Allow an actual sitting to finish
    // past the window, but do not charge yesterday's plate to a new day.
    if ((Task==Occupation::Eat && (!Portions || ServedDay!=Day || (!Done && Course!=Due))) ||
        (Task==Occupation::Drink && !Drinks))
    {
        Task=Occupation::Errand;
        Course=0;
        Done=0;
    }
    if (ServedDay!=Day)
    {
        ServedDay=Day;
        Trips=Meals=0;
        Work=0;
    }
    // Finish service at the table before changing activities. No catch-up meals
    // after their window, and no topping up the pantry at midnight.
    if (Task==Occupation::Eat || Task==Occupation::Drink || Task==Occupation::Toilet) return;
    if (ToiletFree && Resident.NeedsToilet()) Task=Occupation::Toilet;
    else if (Minute>=Bedtime || Minute<Rise) Task=Occupation::Sleep;
    else if (Drinks>0 && Resident.Water<64) Task=Occupation::Drink;
    else if (Due && !(Meals&Due) && Portions>0) { Task=Occupation::Eat; Course=Due; }
    else if (Resident.Fatigue>=62 || (Task==Occupation::Rest && Resident.Fatigue>34)
        || Napping(Minute) || Minute>=Evening ||
        Trips>=(Minute<Lunch?1:Minute<Afternoon?2:3)) Task=Occupation::Rest;
    else Task=Occupation::Errand;
}

bool Family::CanHelp() const
{
    return !Helping && Resident.Fatigue>=5 && Task!=Occupation::Sleep && Task!=Occupation::Toilet;
}

bool Family::BeginCare(bool Nearby)
{
    if (!Nearby || !CanHelp()) return false;
    Helping=true;
    return true;
}

void Family::Advance(double Minutes,bool Arrived,bool Working,bool Nearby,bool PlayerMoving)
{
    const bool Sleeping=Arrived && Task==Occupation::Sleep;
    Settle(*this,Minutes,Arrived,Working);
    if (Helping && (!Nearby || PlayerMoving || Sleeping)) CancelCare();
    const double Assisted=Helping ? (Minutes<HelpMinutes-Care ? Minutes : HelpMinutes-Care) : 0;
    if (Assisted>0) Player.Tick(Assisted,true,false,false);
    if (Minutes>Assisted) Player.Tick(Minutes-Assisted,false,!PlayerMoving,false);
    if (Helping && (Care+=Minutes)>=HelpMinutes)
    {
        Resident.Fatigue=Points(Resident.Fatigue-10);
        CancelCare();
    }
}

// Only a completed action competes for the last portion. Planning does not
// reserve stock, so always check the live household again before crediting it.
void ResidentDay::Settle(Family& House,double Minutes,bool Arrived,bool Working)
{
    const bool Sleeping=Arrived && Task==Occupation::Sleep;
    const bool Resting=Arrived && Task!=Occupation::Errand;
    Resident.Tick(Minutes,Working,Resting,Sleeping,Arrived && Task==Occupation::Rest && !Working);
    if (Working) Work+=Minutes;
    if (!Arrived) return;
    int& Portions=House.Portions;
    int& Drinks=House.Drinks;
    const bool Food=Task==Occupation::Eat;
    if (!Food && Task!=Occupation::Drink) return;
    Done+=Minutes;
    if (Done<(Food?MealMinutes:DrinkMinutes)) return;
    if (Food && Portions>0 && !(Meals&Course))
    {
        --Portions;
        Meals|=Course;
        Resident.Full=Points(Resident.Full+PortionGain);
        Resident.FoodLoad=Points(Resident.FoodLoad+PortionGain*.44);
    }
    if (!Food && Drinks>0)
    {
        --Drinks;
        Resident.Water=Points(Resident.Water+DrinkGain);
        Resident.LiquidLoad=Points(Resident.LiquidLoad+DrinkGain*.52);
    }
    Course=0;
    Done=0;
    Task=Occupation::Errand;
}

void Needs::Store(float* Out) const
{
    Out[0]=float(Full); Out[1]=float(Water); Out[2]=float(Fatigue);
    Out[3]=float(Sleepiness); Out[4]=float(Bladder);
}

bool Needs::Read(const float* In)
{
    for (int I=0; I<Fields; ++I) if (!(In[I]>=0 && In[I]<=100)) return false;
    Full=In[0]; Water=In[1]; Fatigue=In[2]; Sleepiness=In[3]; Bladder=In[4];
    return true;
}

void Needs::StoreDigestion(float* Out) const
{
    Out[0]=float(Bowel); Out[1]=float(LiquidLoad); Out[2]=float(FoodLoad);
}

bool Needs::ReadDigestion(const float* In)
{
    for (int I=0; I<DigestionFields; ++I) if (!(In[I]>=0 && In[I]<=100)) return false;
    Bowel=In[0]; LiquidLoad=In[1]; FoodLoad=In[2];
    return true;
}

void ResidentDay::StoreProgress(float* Out) const
{
    const float Values[]={float(Meals),float(ServedDay),float(Trips),float(Course),float(Task),float(Done),float(Work)};
    static_assert(sizeof(Values)==ProgressFields*sizeof(float));
    for (int I=0;I<ProgressFields;++I) Out[I]=Values[I];
}

bool ResidentDay::ReadProgress(const float* A,const Family& House,int Day)
{
    if (!Counter(A[0],7) || A[1]!=Day || !Counter(A[2],1440) || !Counter(A[3],4) ||
        !Counter(A[4],int(Occupation::Toilet)) || !(A[5]>=0 && A[5]<=MealMinutes) ||
        !(A[6]>=0 && A[6]<=1440)) return false;
    Meals=int(A[0]); ServedDay=Day; Trips=int(A[2]); Course=int(A[3]); Task=Occupation(int(A[4]));
    Done=A[5]; Work=A[6];
    if (Task==Occupation::Eat)
        return House.Portions && (Course==1 || Course==2 || Course==4) && !(Meals&Course);
    if (Course) return false;
    return Task==Occupation::Drink ? House.Drinks && Done<=DrinkMinutes : Done==0;
}

void Family::Store(float* Out) const
{
    Resident.Store(Out);
    Player.Store(Out+Needs::Fields);
    static_assert(Fields==2*Needs::Fields+ProgressFields+4);
    auto* A=Out+2*Needs::Fields;
    A[0]=float(Portions); A[1]=float(Drinks);
    StoreProgress(A+2);
    A[9]=float(Care); A[10]=Helping?1.f:0.f;
}

bool Family::Read(const float* In,int Day)
{
    if (!Resident.Read(In) || !Player.Read(In+Needs::Fields)) return false;
    const auto* A=In+2*Needs::Fields;
    if (!Counter(A[0],9) || !Counter(A[1],12) ||
        !(A[9]>=0 && A[9]<=HelpMinutes) || !Counter(A[10],1)) return false;
    Portions=int(A[0]); Drinks=int(A[1]); Care=A[9]; Helping=A[10]!=0;
    return (Helping || Care==0) && ReadProgress(A+2,*this,Day);
}
}
