#pragma once
#include "ManorSession.h"

namespace Manor
{
// Runtime supplies actual attachment positions and moves the capsule.
// A contact is meaningful only for the current destination.
struct Service
{
    enum Station : int { Store, Prep, Serve, Pause, Count };
    static constexpr int StateFields=Family::Fields+2*Needs::DigestionFields+2;
    static constexpr double Reach=8;
    static constexpr int Errands=3;
    static constexpr float Duration[Errands]={6,14,7};

    static Station Goal(const Session& S)
    {
        switch (S.Home.Task)
        {
        case Occupation::Eat: return Serve;
        case Occupation::Drink: return Prep;
        case Occupation::Errand: return Station(S.Stop);
        default: return Pause;
        }
    }

    // The runtime checks floor contact and line of sight against the live room.
    static bool CareContact(const Session& S,int Contact,bool Clear)
    {
        return S.Playing && Clear && Contact==Pause && S.Home.Task==Occupation::Rest &&
            !S.Player.Moving && !S.Father.Moving && !S.Holding() && S.Dishes.Loan()<0 &&
            Distance(S.Player.Feet,S.Father.Feet)<=Session::CareRange;
    }

    // Do not award sleep, hygiene or any work at an inaccessible fixture.
    static void Advance(Session& S,double Seconds,int Contact,bool Clear=false)
    {
        if (!S.Playing || !(Seconds>0 && Seconds<=1440./Session::MinutesPerSecond)) return;
        const double Minutes=Seconds*Session::MinutesPerSecond;
        S.SetMinute(S.Minute+Minutes);
        auto& Home=S.Home;
        Home.Plan(S.Day,S.Minute,false);
        const auto Before=Home.Task;
        const bool AtGoal=Contact==Goal(S);
        const bool Working=AtGoal && Home.Task==Occupation::Errand;
        const int PreviousTrips=Home.Trips;
        // Contact with this station cannot count toward the next one.
        const double ActiveSeconds=Working && S.Rest<Seconds ? double(S.Rest) : Seconds;
        if (Working)
        {
            S.Rest-=float(ActiveSeconds);
            if (S.Rest<=0)
            {
                if (++S.Stop==Errands) { S.Stop=0; ++Home.Trips; }
                S.Rest=Duration[S.Stop];
            }
        }
        const bool Arrived=AtGoal && Home.Task!=Occupation::Sleep && Home.Task!=Occupation::Toilet;
        const bool Helping=Home.Helping && CareContact(S,Contact,Clear);
        Home.Advance(ActiveSeconds*Session::MinutesPerSecond,Arrived,Working,Helping,S.Player.Moving);
        if (ActiveSeconds<Seconds)
            Home.Advance((Seconds-ActiveSeconds)*Session::MinutesPerSecond,false,false,false,S.Player.Moving);
        // Resolve the next intent before steering. A second drink should not
        // send the resident toward the cupboard for a frame between sips.
        if (Home.Task!=Before || Home.Trips!=PreviousTrips)
            Home.Plan(S.Day,S.Minute,false);
    }

    static void Write(const Session& S,float* Values)
    {
        S.Home.Store(Values);
        auto* Loads=Values+Family::Fields;
        S.Home.Player.StoreDigestion(Loads);
        S.Home.Resident.StoreDigestion(Loads+Needs::DigestionFields);
        Values[StateFields-2]=float(S.Stop);
        Values[StateFields-1]=S.Rest;
    }

    static bool Read(Session& S,int Day,double Minute,const float* Values,int Size)
    {
        if (!Values || Size!=StateFields || Day<1 || !(Minute>=0 && Minute<1440)) return false;
        Family Saved;
        const auto* Loads=Values+Family::Fields;
        if (!Saved.Read(Values,Day) || !Saved.Player.ReadDigestion(Loads) ||
            !Saved.Resident.ReadDigestion(Loads+Needs::DigestionFields) ||
            Saved.Task==Occupation::Toilet ||
            (Saved.Helping && (Saved.Task!=Occupation::Rest || Saved.Care>=Family::HelpMinutes))) return false;
        const float Stop=Values[StateFields-2], Rest=Values[StateFields-1];
        if (!(Stop>=0 && Stop<Errands && int(Stop)==Stop && Rest>0 && Rest<=Duration[int(Stop)])) return false;
        S.Day=Day;
        S.Minute=Minute;
        S.Home=Saved;
        S.Stop=int(Stop);
        S.Rest=Rest;
        return true;
    }
};
}
