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

    static void Advance(Session& S,double Seconds,int Contact,bool Clear=false)
    {
        if (!S.Playing || !(S.Minute>=0 && S.Minute<1440) ||
            !(Seconds>0 && Seconds<=1440./Session::MinutesPerSecond)) return;
        // A frame crossing lunch cannot turn pre-lunch work into eating.
        // Split at the household's scheduled changes, including midnight.
        double Left=Seconds*Session::MinutesPerSecond;
        S.Home.Plan(S.Day,S.Minute,false);
        while (Left>0)
        {
            const double Boundary=Family::NextChange(S.Minute);
            const double Until=Boundary-S.Minute;
            const double Slice=Left<Until ? Left : Until;
            AtStation(S,Slice/Session::MinutesPerSecond,Contact,Clear);
            S.SetMinute(Left<Until ? S.Minute+Slice : Boundary);
            Left-=Slice;
            S.Home.Plan(S.Day,S.Minute,false);
            if (S.Home.Helping && !CareContact(S,Contact,Clear)) S.Home.CancelCare();
        }
    }

private:
    // Do not award sleep, hygiene or any work at an inaccessible fixture.
    static void AtStation(Session& S,double Seconds,int Contact,bool Clear)
    {
        auto& Home=S.Home;
        const bool AtGoal=Contact==Goal(S);
        const bool Working=AtGoal && Home.Task==Occupation::Errand;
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
    }

public:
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
