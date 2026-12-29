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

    // The controller supplies fresh physical contacts. Never persist this view.
    struct Attendance
    {
        ResidentDay& Person;
        int& Stop;
        float& Rest;
        int Contact;
        int Slot=0; // distinct seats or fixtures of the same station type
    };

    static Station Goal(const Session& S) { return Goal(S.Home,S.Stop); }

    static Station Goal(const ResidentDay& Person,int Stop)
    {
        switch (Person.Task)
        {
        case Occupation::Eat: return Serve;
        case Occupation::Drink: return Prep;
        case Occupation::Errand: return Station(Stop);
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

    static bool Advance(Session& S,double Seconds,int Contact,bool Clear=false)
    {
        const Attendance First{S.Home,S.Stop,S.Rest,Contact};
        return AdvanceGroup(S,Seconds,&First,1,Clear);
    }

    // N01 currently has two resident roles. The primary slot wins an exact
    // tie, independent of iteration order. Different slots can work in parallel.
    static bool AdvanceGroup(Session& S,double Seconds,const Attendance* Group,int Size,bool Clear=false)
    {
        if (!S.Playing || !(S.Minute>=0 && S.Minute<1440) ||
            !(Seconds>0 && Seconds<=1440./Session::MinutesPerSecond) ||
            !Group || Size<1 || Size>2) return false;
        const int First=&Group[0].Person==&S.Home ? 0 : 1;
        if (First>=Size || &Group[First].Person!=&S.Home ||
            &Group[First].Stop!=&S.Stop || &Group[First].Rest!=&S.Rest) return false;
        for (int I=0; I<Size; ++I)
        {
            const auto& A=Group[I];
            if (A.Stop<0 || A.Stop>=Errands || !(A.Rest>0 && A.Rest<=Duration[A.Stop]) ||
                A.Slot<0 || A.Contact< -1 || A.Contact>Count) return false;
            if (I!=First && (&A.Person==&S.Home || &A.Stop==&S.Stop || &A.Rest==&S.Rest)) return false;
        }
        const int Contact=Group[First].Contact;
        const auto Plan=[&]()
        {
            for (int I=0; I<Size; ++I)
                Group[I].Person.Choose(S.Home,S.Day,S.Minute,false);
        };
        // A frame crossing lunch cannot turn pre-lunch work into eating.
        // Split at the household's scheduled changes, including midnight.
        double Left=Seconds*Session::MinutesPerSecond;
        Plan();
        while (Left>0)
        {
            const double Boundary=Family::NextChange(S.Minute);
            const double Until=Boundary-S.Minute;
            const double Slice=Left<Until ? Left : Until;
            const auto& A=Group[First];
            const double Span=Slice/Session::MinutesPerSecond;
            if (Size==1) AtStation(S,Span,A,Clear);
            else
            {
                const auto& B=Group[1-First];
                const bool Same=A.Contact==B.Contact && A.Contact==Goal(A.Person,A.Stop) &&
                    B.Contact==Goal(B.Person,B.Stop);
                const bool Exclusive=Same && A.Slot==B.Slot;
                // Food and water have a shared cost. Resolve the closest
                // completion first even if both fall inside one long frame.
                const bool SecondFirst=Same && Priority(B)>Priority(A);
                AtStation(S,Span,SecondFirst?B:A,Clear);
                AtStation(S,Span,SecondFirst?A:B,Clear,!Exclusive);
            }
            S.SetMinute(Left<Until ? S.Minute+Slice : Boundary);
            Left-=Slice;
            Plan();
            if (S.Home.Helping && !CareContact(S,Contact,Clear)) S.Home.CancelCare();
        }
        return true;
    }

private:
    static double Priority(const Attendance& A)
    {
        const auto& P=A.Person;
        if (P.Task==Occupation::Eat || P.Task==Occupation::Drink) return 1+P.Done;
        if (P.Task==Occupation::Errand) return 1-A.Rest/Duration[A.Stop];
        return 0;
    }

    // Do not award sleep, hygiene or any work at an inaccessible fixture.
    static void AtStation(Session& S,double Seconds,const Attendance& Who,bool Clear,bool Available=true)
    {
        auto& Home=Who.Person;
        const bool AtGoal=Available && Who.Contact==Goal(Home,Who.Stop);
        const bool Working=AtGoal && Home.Task==Occupation::Errand;
        // Contact with this station cannot count toward the next one.
        const double ActiveSeconds=Working && Who.Rest<Seconds ? double(Who.Rest) : Seconds;
        if (Working)
        {
            Who.Rest-=float(ActiveSeconds);
            if (Who.Rest<=0)
            {
                if (++Who.Stop==Errands) { Who.Stop=0; ++Home.Trips; }
                Who.Rest=Duration[Who.Stop];
            }
        }
        const bool Arrived=AtGoal && Home.Task!=Occupation::Sleep && Home.Task!=Occupation::Toilet;
        const auto Settle=[&](double Span,bool There,bool OnDuty)
        {
            const double Minutes=Span*Session::MinutesPerSecond;
            if (&Home==&S.Home)
            {
                const bool Helping=Available && S.Home.Helping && CareContact(S,Who.Contact,Clear);
                S.Home.Advance(Minutes,There,OnDuty,Helping,S.Player.Moving);
            }
            else Home.Settle(S.Home,Minutes,There,OnDuty);
        };
        Settle(ActiveSeconds,Arrived,Working);
        if (ActiveSeconds<Seconds) Settle(Seconds-ActiveSeconds,false,false);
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
