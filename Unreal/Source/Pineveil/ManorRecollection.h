#pragma once
#include "ManorFloor.h"

namespace Manor
{
// Personal evidence about one requested article. Only an observation can
// change the remembered location. No actor pointer or world lookup here.
struct Recollection
{
    UseSite Site{};
    Point Seen{};
    double Witnessed=-1, AttendUntil=0, QuietUntil=0;

    bool Witness(Point Object,Point Stand,double At,bool Visible)
    {
        if (!Visible || At<Witnessed || (Object-Stand).Length()<1) return false;
        if (Witnessed<0 || (Seen-Object).Length()>1.f)
        {
            Seen=Object;
            Site={Stand,(Seen-Stand).Unit()};
            Witnessed=At;
        }
        return true;
    }

    // Durations use the same game minutes as household work, including
    // across midnight. Looking at someone is not an invitation to talk.
    bool Call(double At,bool Nearby)
    {
        if (!Nearby || At<QuietUntil) return false;
        AttendUntil=At+3;
        QuietUntil=At+15;
        return true;
    }

    bool Listening(double At,bool Available)
    {
        if (!Available) AttendUntil=0;
        return At<AttendUntil;
    }

    bool Valid(double At) const
    {
        if (!(AttendUntil>=0 && AttendUntil<=At+3 && QuietUntil>=AttendUntil && QuietUntil<=At+15))
            return false;
        if (Witnessed==-1) return true;
        const float Span=(Seen-Site.Stop).Length();
        return Witnessed>=0 && Witnessed<=At && Span>=1 && Span<=100;
    }
};
}
