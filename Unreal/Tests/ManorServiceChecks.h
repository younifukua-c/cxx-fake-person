#pragma once
#include "ManorService.h"

static int ServiceChecks()
{
    Session S;
    S.Playing=true;
    S.Rest=Service::Duration[0];
    for (int I=0; I<50; ++I) Service::Advance(S,.8,Service::Count);
    VERIFY(S.Minute>599.999 && S.Minute<600.001);
    VERIFY(S.Home.Work==0 && S.Stop==0 && S.Home.Trips==0);
    for (int K=0; K<Service::Errands; ++K)
    {
        VERIFY(Service::Goal(S)==K);
        for (int I=0; I<int(Service::Duration[K]); ++I) Service::Advance(S,1,K);
    }
    VERIFY(S.Home.Trips==1 && S.Home.Work==40.5);
    Service::Advance(S,1,Service::Count);
    VERIFY(Service::Goal(S)==Service::Pause);
    S.Minute=719.5;
    Service::Advance(S,1,Service::Pause);
    VERIFY(Service::Goal(S)==Service::Serve && S.Home.Portions==9 && S.Home.Done==0);
    for (int I=0; I<6; ++I) Service::Advance(S,1,Service::Serve);
    float Save[Service::StateFields];
    Service::Write(S,Save);
    Session T;
    T.Playing=true;
    VERIFY(Service::Read(T,S.Day,S.Minute,Save,Service::StateFields));
    VERIFY(T.Home.Done==9 && T.Home.Portions==9);
    for (int I=0; I<12; ++I) Service::Advance(T,1,Service::Prep);
    VERIFY(T.Home.Done==9 && T.Home.Portions==9);
    for (int I=0; I<10; ++I) Service::Advance(T,1,Service::Serve);
    VERIFY(T.Home.Portions==8 && T.Home.Meals==2);
    Save[Service::StateFields-2]=-1;
    VERIFY(!Service::Read(T,S.Day,S.Minute,Save,Service::StateFields));
    VERIFY(T.Home.Portions==8);
    T.Minute=1439.5;
    const double Tired=T.Home.Resident.Sleepiness;
    Service::Advance(T,1,Service::Pause);
    VERIFY(T.Day==2 && T.Minute==1 && T.Home.ServedDay==2 && T.Home.Resident.Sleepiness>Tired);
    T.Playing=false;
    Service::Advance(T,1,Service::Count);
    VERIFY(T.Minute==1);
    Session U;
    U.Playing=true;
    U.Watching=true;
    U.Rest=Service::Duration[0];
    Service::Advance(U,2,Service::Store);
    U.Home.Resident.Water=40;
    Service::Advance(U,1,Service::Store);
    VERIFY(Service::Goal(U)==Service::Prep && U.Rest==4 && U.Home.Work==3);
    Service::Advance(U,1,Service::Prep);
    VERIFY(U.Home.Done==1.5 && U.Home.Drinks==12);
    Service::Write(U,Save);
    VERIFY(!Service::Read(U,U.Day,U.Minute,Save,Service::StateFields-1));
    VERIFY(!Service::Read(U,U.Day,1440,Save,Service::StateFields));
    VERIFY(Service::Read(U,U.Day,U.Minute,Save,Service::StateFields));
    Service::Advance(U,1,Service::Count);
    VERIFY(U.Home.Done==1.5 && U.Home.Drinks==12);
    Service::Advance(U,.5,Service::Prep);
    VERIFY(U.Home.Drinks==11 && U.Home.Resident.LiquidLoad>0);
    VERIFY(U.Home.Resident.Water<64 && Service::Goal(U)==Service::Prep && U.Rest==4);
    Service::Advance(U,1.5,Service::Prep);
    VERIFY(U.Home.Drinks==10 && U.Home.Resident.Water>=64);
    VERIFY(Service::Goal(U)==Service::Store && U.Rest==4);
    Service::Advance(U,2,Service::Store);
    Service::Advance(U,2,Service::Store);
    VERIFY(U.Stop==1 && U.Home.Work==9 && U.Watching);
    Session V;
    V.Playing=true;
    V.Home.Resident.Water=55;
    Service::Advance(V,1.5,Service::Prep);
    VERIFY(V.Home.Drinks==11 && Service::Goal(V)==Service::Store);
    Service::Advance(V,1.5,Service::Prep);
    VERIFY(V.Home.Drinks==11 && V.Home.Work==0);
    return 0;
}
