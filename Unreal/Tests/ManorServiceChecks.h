#pragma once
#include "ManorService.h"
#include "ManorResidentShift.h"
#include "ManorRecollection.h"

static int ServiceChecks()
{
    // No fixed Dusk stack or shared dining spot in the split-wing scene.
    Session Portable;
    auto& Rack=Portable.Dishes;
    const int LooseSlots[]={5,Storage::Plate,Storage::Chopsticks};
    for (const int Slot : LooseSlots)
    {
        VERIFY(!Rack.Transfer(Slot,true,true,false,true));
        VERIFY(!Rack.Transfer(Slot,true,true,true,false));
        VERIFY(!Portable.Holding() && Rack.Transfer(Slot,true,true,true,true));
        VERIFY(Portable.Holding() && Rack.Held()==Slot && !Rack.Transfer(1,true,true,true,true));
        VERIFY(!Rack.Transfer(Slot,false,false,true,false) && Rack.Held()==Slot);
        VERIFY(!Rack.Transfer(Slot,false,false,false,true) && Rack.Held()==Slot);
        VERIFY(Rack.Transfer(Slot,false,false,true,true) && !Portable.Holding());
        VERIFY(!Rack.Transfer(Slot,false,false,true,true) && !Rack.Transfer(Slot,true,true,true,true));
        VERIFY(Rack.Transfer(Slot,true,false,true,true) && Rack.Transfer(Slot,false,true,true,true));
        VERIFY(Rack.Items[Slot].Place==BowlPlace::Shelf && Rack.Items[1].Place==BowlPlace::Shelf);
    }
    VERIFY(!Rack.Transfer(Storage::Plan,true,true,true,true));
    VERIFY(!Rack.Transfer(Storage::Broom,true,true,true,true));
    Rack.Items[Storage::Plan].Place=BowlPlace::Held;
    VERIFY(!Rack.Transfer(5,true,true,true,true) && Rack.Held()==Storage::Plan);
    // A changed world or a temporary conversation isn't a new observation.
    Recollection Recall;
    const Point First{20,0},Other{180,90};
    VERIFY(Recall.Witness(First,{-30,0},540,true));
    VERIFY(!Recall.Witness(Other,{130,90},541,false));
    VERIFY(Recall.Site.Stop.X==-30 && Recall.Witnessed==540);
    VERIFY(!Recall.Call(541,false) && Recall.Call(542,true));
    VERIFY(Recall.Listening(543,true) && !Recall.Call(543,true));
    VERIFY(!Recall.Listening(545,true) && Recall.Site.Stop.X==-30);
    VERIFY(Recall.Witness(Other,{130,90},546,true));
    VERIFY(!Recall.Witness(First,{-30,0},544,true));
    VERIFY(Recall.Site.Stop.X==130 && Recall.Valid(546) && !Recall.Valid(545));
    VERIFY(Recall.Call(558,true) && !Recall.Listening(559,false));
    VERIFY(!Recall.Listening(560,true) && !Recall.Call(560,true));
    // A second witness can answer while the first is still cooling down.
    Recollection PeerRecall;
    VERIFY(PeerRecall.Witness(First,{-30,0},559,true) && PeerRecall.Call(560,true));
    VERIFY(PeerRecall.Listening(561,true) && !Recall.Listening(561,true));
    VERIFY(!PeerRecall.Listening(562,false) && !PeerRecall.Call(562,true));
    VERIFY(PeerRecall.Seen.X==First.X && Recall.Seen.X==Other.X);
    VERIFY(Recall.Call(573,true) && !PeerRecall.Call(573,true));
    VERIFY(Recall.Valid(573) && PeerRecall.Valid(573));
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

    // The same visit spanning 11:59 to 12:02, at two frame rates. The first
    // minute belongs to the previous task. Only two count toward lunch.
    Session Last;
    Last.Playing=true;
    Last.Minute=Family::Lunch-1;
    Last.Rest=Service::Duration[0];
    Last.Home.Portions=1;
    Session Split=Last;
    Service::Advance(Last,2,Service::Serve);
    for (int I=0; I<4; ++I) Service::Advance(Split,.5,Service::Serve);
    VERIFY(Last.Home.Done==2 && Split.Home.Done==Last.Home.Done && Last.Minute==Split.Minute);
    VERIFY(Last.Home.Work==0 && Last.Home.Portions==1 && Last.Home.Meals==0);
    Service::Write(Last,Save);
    VERIFY(Service::Read(Split,Last.Day,Last.Minute,Save,Service::StateFields));
    Service::Advance(Split,1,Service::Count);
    VERIFY(Split.Home.Done==2 && Split.Home.Portions==1);
    for (int I=0; I<11; ++I) Service::Advance(Split,1,Service::Serve);
    VERIFY(Split.Home.Meals==2 && !Split.Home.Portions);
    Service::Write(Split,Save);
    VERIFY(Service::Read(Last,Split.Day,Split.Minute,Save,Service::StateFields));
    Service::Advance(Last,2,Service::Serve);
    VERIFY(Last.Home.Meals==2 && !Last.Home.Portions && !Last.Home.Done);

    // A meal or sip in progress does not reserve stock. Losing the last
    // serving cancels the task without feeding its claimant or spoiling a save.
    Session Empty;
    Empty.Playing=true;
    Empty.Minute=Family::Lunch;
    Empty.Home.Portions=1;
    Empty.Home.Drinks=1;
    Service::Advance(Empty,1,Service::Serve);
    VERIFY(Empty.Home.Done==1.5);
    Empty.Home.Portions=0;
    Service::Advance(Empty,1,Service::Serve);
    VERIFY(!Empty.Home.Done && !Empty.Home.Meals && !Empty.Home.Course && !Empty.Home.Resident.FoodLoad);
    Empty.Home.Resident.Water=30;
    Service::Advance(Empty,1,Service::Prep);
    VERIFY(Empty.Home.Done==1.5 && Empty.Home.Drinks==1);
    Session Thirsty=Empty;
    Empty.Home.Drinks=0;
    Service::Advance(Empty,1,Service::Prep);
    VERIFY(!Empty.Home.Done && !Empty.Home.Resident.LiquidLoad && Empty.Home.Resident.Water<30);
    Service::Write(Empty,Save);
    VERIFY(Service::Read(Last,Empty.Day,Empty.Minute,Save,Service::StateFields));
    Service::Advance(Thirsty,1,Service::Prep);
    VERIFY(!Thirsty.Home.Drinks && Thirsty.Home.Resident.Water>50);
    Service::Advance(Thirsty,2,Service::Prep);
    VERIFY(!Thirsty.Home.Drinks && Thirsty.Home.Resident.Water<54);

    Session Night;
    Night.Playing=true;
    Night.Minute=1439;
    Night.Home.Drinks=1;
    Night.Home.Task=Occupation::Drink;
    Night.Home.Done=1;
    Service::Advance(Night,2,Service::Prep);
    VERIFY(Night.Day==2 && Night.Minute==2 && Night.Home.ServedDay==2);
    VERIFY(!Night.Home.Drinks && !Night.Home.Done && Night.Home.Task==Occupation::Sleep);

    // One accepted interval, one player metabolism, two distinct jobs. A
    // call removes contact only from its recipient. Watching changes neither.
    Session Both;
    Both.Playing=true;
    Both.Watching=true;
    Both.Rest=Service::Duration[0];
    Session Solo=Both;
    ResidentDay OtherDay;
    int OtherStop=0;
    float OtherRest=Service::Duration[0];
    Service::Attendance Group[]={{Both.Home,Both.Stop,Both.Rest,Service::Count},
        {OtherDay,OtherStop,OtherRest,Service::Store,1}};
    Service::AdvanceGroup(Both,2,Group,2);
    Service::Advance(Solo,2,Service::Count);
    VERIFY(Both.Minute==543 && Both.Home.Player.Water==Solo.Home.Player.Water);
    VERIFY(Both.Home.Work==0 && Both.Rest==6 && OtherDay.Work==3 && OtherRest==4);
    Group[0].Contact=Service::Store;
    for (int I=0; I<2; ++I) Service::AdvanceGroup(Both,2,Group,2);
    VERIFY(Both.Rest==2 && Both.Stop==0 && OtherRest==14 && OtherStop==1);
    VERIFY(Both.Home.Work==6 && OtherDay.Work==9 && Both.Minute==549);

    // Next morning one is thirsty while the other eats. A duplicate entry
    // must be rejected before mutating needs, the clock or the shared stock.
    Both.Day=2;
    Both.Minute=Family::Breakfast;
    Both.Home.Drinks=Both.Home.Portions=1;
    OtherDay.Resident.Water=50;
    Group[0].Contact=Service::Serve;
    Group[1].Contact=Service::Prep;
    Service::Attendance Duplicate[]={Group[0],Group[1],Group[1]};
    Service::AdvanceGroup(Both,2,Duplicate,3);
    VERIFY(Both.Minute==Family::Breakfast && Both.Home.Drinks==1 && OtherDay.Resident.Water==50);
    Service::AdvanceGroup(Both,2,Group,2);
    VERIFY(Both.Minute==393 && Both.Home.Done==3 && !Both.Home.Drinks);
    VERIFY(OtherDay.Resident.LiquidLoad>0 && Both.Home.Resident.LiquidLoad==0);
    VERIFY(OtherDay.Task==Occupation::Eat && !OtherDay.Done);
    Group[1].Contact=Service::Serve;
    for (int I=0; I<5; ++I) Service::AdvanceGroup(Both,2,Group,2);
    VERIFY(Both.Home.Meals==1 && !Both.Home.Portions && Both.Home.Resident.FoodLoad>0);
    VERIFY(!OtherDay.Meals && !OtherDay.Done && !OtherDay.Resident.FoodLoad);

    // One physical place cannot pay two people for the same work.
    Session Only;
    Only.Playing=true;
    Only.Rest=Service::Duration[0];
    int StopB=0;
    float RestB=Only.Rest;
    ResidentDay DayB;
    Service::Attendance Pair[]={{DayB,StopB,RestB,Service::Store},
        {Only.Home,Only.Stop,Only.Rest,Service::Store}};
    VERIFY(Service::AdvanceGroup(Only,1,Pair,2) && Only.Home.Work==1.5 && !DayB.Work);
    Service::Attendance Aliased[]={{DayB,StopB,Only.Rest,Service::Store},Pair[1]};
    VERIFY(!Service::AdvanceGroup(Only,1,Aliased,2) && Only.Minute==541.5);
    // At two seats, the one due first gets the final portion. A slow
    // frame and the opposite enumeration order must agree.
    for (int I=0;I<2;++I)
    {
        Session Dinner;
        Dinner.Playing=true;
        Dinner.Minute=Family::Supper;
        Dinner.Home.Portions=1;
        ResidentDay Guest;
        Dinner.Home.Plan(1,Dinner.Minute,false);
        Guest.Choose(Dinner.Home,1,Dinner.Minute,false);
        Dinner.Home.Done=16.5;
        Guest.Done=17.8;
        Service::Attendance A{Dinner.Home,Dinner.Stop,Dinner.Rest,Service::Serve};
        Service::Attendance B{Guest,StopB,RestB,Service::Serve,1};
        Service::Attendance Seats[]={I?B:A,I?A:B};
        const int Frames=I?10:1;
        for (int J=0;J<Frames;++J)
            VERIFY(Service::AdvanceGroup(Dinner,1./Frames,Seats,2));
        VERIFY(Guest.Meals==4 && !Dinner.Home.Meals && !Dinner.Home.Portions && !Dinner.Home.Done);
    }
    Session Break;
    Break.Playing=true;
    Break.Home.Trips=1;
    const double BeforeBreak=Break.Home.Resident.Sleepiness;
    Service::Advance(Break,1,Service::Pause);
    VERIFY(Break.Home.Resident.Sleepiness==BeforeBreak);
    Service::Advance(Break,1,Service::Count);
    VERIFY(Break.Home.Resident.Sleepiness>BeforeBreak);
    // A second occupant resumes only personal progress and needs. Never
    // import someone else's meals or a second copy of household stock.
    ResidentShift Pending;
    Pending.Resident.HandsSoiled=true;
    Pending.Resident.LiquidLoad=8;
    Pending.Stop=1;
    Pending.Rest=4.5f;
    Pending.Trips=2;
    Pending.Meals=1;
    float Personal[ResidentShift::Fields];
    Pending.Write(Personal);
    ResidentShift Loaded;
    VERIFY(Loaded.Read(Personal,ResidentShift::Fields,Break));
    VERIFY(Loaded.Stop==1 && Loaded.Rest==4.5f && Loaded.Trips==2 && Loaded.Meals==1);
    VERIFY(Loaded.Resident.HandsSoiled && Loaded.Resident.LiquidLoad==8);
    VERIFY(!Break.Home.Resident.HandsSoiled && Break.Home.Meals==0 && Break.Home.Portions==9);
    VERIFY(!Loaded.Read(Personal,ResidentShift::Fields-1,Break));
    Personal[ResidentShift::Fields-1]=Service::Duration[1]+1;
    VERIFY(!Loaded.Read(Personal,ResidentShift::Fields,Break) && Loaded.Rest==4.5f);
    Pending.Write(Personal);
    Personal[ResidentShift::Fields-3]=2;
    VERIFY(!Loaded.Read(Personal,ResidentShift::Fields,Break) && Loaded.Resident.HandsSoiled);
    // Same two minutes, either one update or half-minute slices.
    for (int Low=0; Low<3; ++Low)
    {
        Needs Once;
        Once.Fatigue=60;
        if (Low!=1) Once.Water=25+46./1440;
        if (Low!=0) Once.Full=25+42./1440;
        Needs Pieces=Once;
        Once.Tick(2,false,true,false);
        for (int I=0; I<4; ++I) Pieces.Tick(.5,false,true,false);
        VERIFY(Once.Fatigue>59.804999 && Once.Fatigue<59.805001);
        VERIFY(Pieces.Fatigue>Once.Fatigue-.000001 && Pieces.Fatigue<Once.Fatigue+.000001);
        Once.Tick(2,true,false,false);
        VERIFY(Once.Fatigue>60.030999 && Once.Fatigue<60.031001);
    }
    return 0;
}
