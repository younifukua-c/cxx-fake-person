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
    Session Source;
    Source.Playing=true;
    Source.Watching=true;
    Source.Rest=Service::Duration[0];
    Service::Advance(Source,2,Service::Store);
    Source.Home.Resident.Water=40;
    Service::Advance(Source,1,Service::Store);
    VERIFY(Service::Goal(Source)==Service::Prep && Source.Rest==4 && Source.Home.Work==3);
    Service::Advance(Source,1,Service::Prep);
    VERIFY(Source.Home.Done==1.5 && Source.Home.Drinks==12);
    Service::Write(Source,Save);
    Session U;
    U.Playing=true;
    VERIFY(!Service::Read(U,Source.Day,Source.Minute,Save,Service::StateFields-1));
    VERIFY(!Service::Read(U,Source.Day,1440,Save,Service::StateFields));
    VERIFY(Service::Read(U,Source.Day,Source.Minute,Save,Service::StateFields));
    // Only the UE checkpoint owns the watch preference, outside the family array.
    VERIFY(!U.Watching && U.Minute==Source.Minute && U.Home.Work==3);
    U.Watching=true;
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
    Session Short;
    Short.Rest=.1f;
    Service::Write(Short,Save);
    Session Restored;
    Restored.Playing=true;
    VERIFY(Service::Read(Restored,Short.Day,Short.Minute,Save,Service::StateFields));
    Service::Advance(Restored,.8,Service::Store);
    VERIFY(Restored.Stop==1 && Restored.Rest==Service::Duration[1]);
    VERIFY(Restored.Home.Work>.14999 && Restored.Home.Work<.15001);
    VERIFY(Restored.Minute>541.19999 && Restored.Minute<541.20001);
    VERIFY(Restored.Home.Player.Full<79.966 && Restored.Home.Player.Full>79.964);
    Service::Advance(Restored,.8,Service::Store);
    VERIFY(Restored.Rest==Service::Duration[1] && Restored.Home.Work<.15001);
    Save[Service::StateFields-1]=0;
    VERIFY(!Service::Read(Restored,Short.Day,Short.Minute,Save,Service::StateFields));
    VERIFY(Restored.Stop==1 && Restored.Rest==Service::Duration[1]);

    Session Resting;
    Resting.Playing=true;
    Resting.Home.Trips=1;
    Resting.Home.Resident.Fatigue=35;
    Resting.Player.Feet={0,0};
    Resting.Father.Feet={60,0};
    Service::Advance(Resting,1,Service::Pause);
    VERIFY(!Service::CareContact(Resting,Service::Pause,false));
    VERIFY(!Service::CareContact(Resting,Service::Store,true));
    VERIFY(Resting.Home.BeginCare(Service::CareContact(Resting,Service::Pause,true)));
    Service::Advance(Resting,2,Service::Pause,true);
    VERIFY(Resting.Home.Helping && Resting.Home.Care==3);
    Service::Write(Resting,Save);
    Session Help;
    Help.Playing=true;
    VERIFY(Service::Read(Help,Resting.Day,Resting.Minute,Save,Service::StateFields));
    Help.Player=Resting.Player;
    Help.Father=Resting.Father;
    const double Effort=Help.Home.Player.Fatigue;
    for (int Why=0; Why<6; ++Why)
    {
        Session Cancelled=Help;
        if (Why==1) Cancelled.Player.Moving=true;
        if (Why==2) Cancelled.Father.Moving=true;
        if (Why==3) Cancelled.Father.Feet.X=Session::CareRange+1;
        if (Why==4) Cancelled.Dishes.Items[Storage::Plan].Place=BowlPlace::Held;
        Service::Advance(Cancelled,1,Why==5 ? -1 : int(Service::Pause),Why!=0);
        VERIFY(!Cancelled.Home.Helping && Cancelled.Home.Care==0);
        VERIFY(Cancelled.Home.Player.Fatigue<=Effort && Cancelled.Home.Resident.Fatigue>33);
        VERIFY(Cancelled.Minute==Help.Minute+1.5 && Cancelled.Home.Work==0);
    }
    Service::Advance(Help,1,Service::Pause,true);
    VERIFY(!Help.Home.Helping && Help.Home.Resident.Fatigue<25);
    // Only the last minute of help is effort. The remaining half is rest.
    VERIFY(Help.Home.Player.Fatigue>Effort+.047 && Help.Home.Player.Fatigue<Effort+.049);
    Service::Advance(Help,1,Service::Pause,true);
    VERIFY(Help.Home.Resident.Fatigue>23);

    Session Blocked;
    Blocked.Playing=true;
    Blocked.Minute=720;
    Service::Advance(Blocked,1,-1);
    VERIFY(Blocked.Home.Task==Occupation::Eat && Blocked.Home.Done==0);
    Service::Advance(Blocked,90,-1);
    VERIFY(Blocked.Home.Task!=Occupation::Eat && !Blocked.Home.Course && Blocked.Home.Portions==9);
    VERIFY(Blocked.Minute==856.5 && Blocked.Home.Player.Water<78 && Blocked.Home.Work==0);
    Blocked.Minute=1214;
    Service::Advance(Blocked,.5,Service::Serve);
    VERIFY(Blocked.Home.Done==.75);
    Service::Advance(Blocked,12,Service::Serve);
    VERIFY(Blocked.Home.Portions==8 && Blocked.Home.Meals==4);
    Service::Advance(Blocked,140,-1);
    VERIFY(Blocked.Day==2 && !Blocked.Home.Meals && Blocked.Home.Portions==8);
    return 0;
}
