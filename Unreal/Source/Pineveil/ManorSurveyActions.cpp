#include "PineveilPlay.h"
#include "Camera/CameraActor.h"
#include "Components/StaticMeshComponent.h"
#include "GameFramework/Character.h"
#include "Engine/World.h"
#include "CollisionQueryParams.h"
#include "CollisionShape.h"

namespace
{
// Sample the collision of the actual backrest. Imported mesh pivots differ
// even for chairs facing the same direction.
FVector DrawDirection(AActor* Seat)
{
    FVector C,H;
    Seat->GetActorBounds(true,C,H);
    if (FMath::Max(H.X,H.Y)>46 || H.Z<30) return FVector::ZeroVector;
    auto* Shape=Seat->FindComponentByClass<UStaticMeshComponent>();
    if (!Shape) return FVector::ZeroVector;
    FCollisionQueryParams Query;
    Query.bTraceComplex=true;
    FVector Average=FVector::ZeroVector;
    for (int I=0; I<48; ++I)
    {
        const FVector D=FRotator(0,7.5*I,0).Vector();
        const FVector P=C+FVector(0,0,.74*H.Z);
        FHitResult Hit;
        if (Shape->LineTraceComponent(Hit,P,P+D*55,Query)) Average+=D;
    }
    return Average.GetSafeNormal();
}

FTransform Swing(AActor* Leaf,const FTransform& Closed,double Alpha)
{
    const FVector Size=Closed.GetScale3D()*50;
    const bool AlongX=Leaf->ActorHasTag(TEXT("Pivot.XMin")) || Leaf->ActorHasTag(TEXT("Pivot.XMax"));
    const bool Low=Leaf->ActorHasTag(TEXT("Pivot.XMin")) || Leaf->ActorHasTag(TEXT("Pivot.YMin"));
    const double Sign=Leaf->ActorHasTag(TEXT("Swing.Positive"))?1.:-1.;
    const FVector Centre=Closed.GetLocation();
    const FVector Radius=Closed.TransformVectorNoScale(AlongX ? FVector(Size.X+.4,0,0) :
        FVector(0,Size.Y+.4,0))*(Low?1.:-1.);
    const FQuat Turn(FVector::UpVector,Sign*Alpha*HALF_PI);
    return FTransform(Turn*Closed.GetRotation(),Centre-Radius+Turn.RotateVector(Radius),Closed.GetScale3D());
}
}

bool APineveilController::AdjustFixture(FName Id,bool Active,bool Restore)
{
    auto* A=Fixtures.FindChecked(Id).Get();
    if (!A) return false;
    const auto& Home=AtRest.FindChecked(Id);
    const bool Hinged=A->ActorHasTag(TEXT("Role.Leaf"));
    FTransform Goal=Home;
    if (Hinged) Goal=Swing(A,Home,Active?1:0);
    else if (Active)
    {
        const FVector Direction=DrawDirection(A);
        if (Direction.IsNearlyZero()) return false;
        Goal.AddToTranslation(Direction*45);
    }
    if (!Restore)
    {
        FCollisionQueryParams Query;
        Query.bTraceComplex=true;
        Query.AddIgnoredActor(A);
        if (Hinged)
        {
            // Every fixed jamb is an intended contact. Check moving occupants
            // throughout the sweep before moving the leaf or its children.
            const auto Box=FCollisionShape::MakeBox(Home.GetScale3D()*50);
            for (int I=0; I<=30; ++I)
            {
                const auto T=Swing(A,Home,I/30.);
                if (Carry.Blocks(T.GetLocation(),Home.GetScale3D()*50,T.GetRotation()) ||
                    GetWorld()->OverlapAnyTestByObjectType(T.GetLocation(),T.GetRotation(),
                    FCollisionObjectQueryParams(ECC_Pawn),Box,Query)) return false;
            }
        }
        else
        {
            FVector C,H;
            A->GetActorBounds(true,C,H);
            const FVector End=C+Goal.GetLocation()-A->GetActorLocation();
            if (Carry.Blocks((C+End)*.5,H+(End-C).GetAbs()*.5,FQuat::Identity)) return false;
            if (GetWorld()->SweepTestByChannel(C,End,FQuat::Identity,ECC_Pawn,
                FCollisionShape::MakeCapsule(19,H.Z-2),Query)) return false;
        }
    }
    if (!A->SetActorTransform(Goal,false,nullptr,ETeleportType::TeleportPhysics)) return false;
    if (!Restore)
    {
        ResidentRoute.ObstacleChanged();
        if (Housemate.IsValid()) HousemateRoute.ObstacleChanged();
        ResidentWashBlocked=HousemateWashBlocked=false;
        RetryWashAt=0;
        ClickRoute.ObstacleChanged();
    }
    return true;
}

bool APineveilController::PickSurvey(FHitResult& Target) const
{
    float X=0,Y=0;
    FCollisionQueryParams Pick;
    Pick.bTraceComplex=true;
    Pick.AddIgnoredActor(SurveyPawn);
    if (const auto* Held=Carry.HeldActor(Game)) Pick.AddIgnoredActor(Held);
    for (const auto& Weak : Cutaway)
        if (Weak.IsValid()) Pick.AddIgnoredActor(Weak.Get());
    return GetMousePosition(X,Y) &&
        GetHitResultAtScreenPosition(FVector2D(X,Y),ECC_Visibility,Pick,Target) && Target.GetActor();
}

ACharacter* APineveilController::ResidentTarget(bool CanPick) const
{
    // A missing or obscured target never redirects a call to the other resident.
    if (Game.Watching) return WatchTarget.Get();
    if (HousemateId.IsNone()) return SurveyResident.Get();
    FHitResult Hit;
    if (!CanPick || !PickSurvey(Hit)) return nullptr;
    auto* Person=Cast<ACharacter>(Hit.GetActor());
    return Person==SurveyResident.Get() || Person==Housemate.Get() ? Person : nullptr;
}

void APineveilController::WatchResident(ACharacter* Person)
{
    const bool Begin=Person && (!Game.Watching || Person!=WatchTarget.Get());
    if (Begin && !SurveySight(*Person,70)) return;
    Game.Watching=Begin;
    WatchTarget=Begin ? Person : nullptr;
    Obscured=0;
}

ACharacter* APineveilController::VisibleWatch() const
{
    auto* Person=WatchTarget.Get();
    if (!Game.Watching || !Person) return nullptr;
    if (Person==SurveyResident.Get()) return SurveyVisible ? Person : nullptr;
    return Person==Housemate.Get() && HousemateVisible ? Person : nullptr;
}

void APineveilController::SurveyInteract(bool Mouse)
{
    FHitResult Target;
    if (Mouse)
    {
        if (!PickSurvey(Target)) return;
        auto* Hit=Target.GetActor();
        if (Carry.Select(Target,*SurveyPawn,Game))
        {
            WalkTo.Reset();
            ClickRoute.Cancel();
            return;
        }
        if (SelectWash(*Hit)) return;
        if (Crops.Owns(Hit))
        {
            WalkTo.Reset();
            if (Yard.IsSet()) Crops.Select(Target,*SurveyPawn,Game,Yard.GetValue());
            return;
        }
        if (Hit->ActorHasTag(TEXT("Role.Coop")))
        {
            WalkTo.Reset();
            if (Yard.IsSet()) Pen.Select(Target,*SurveyPawn,Game,Yard.GetValue(),WorldSeed);
            if (Pen.Work.Intent!=Manor::PenUse::None)
            {
                const auto To=(Target.ImpactPoint-SurveyPawn->GetActorLocation()).GetSafeNormal2D();
                if (!To.IsNearlyZero()) Game.Player.Facing={float(To.X),float(To.Y)};
            }
            return;
        }
        if (Hit==SurveyResident.Get() || Hit==Housemate.Get())
        {
            WatchResident(Cast<ACharacter>(Hit));
            return;
        }
        if (Hit->ActorHasTag(TEXT("Role.Floor")) || Hit->ActorHasTag(TEXT("Role.Deck")) ||
            Hit->ActorHasTag(TEXT("Role.Soil")) || Hit->ActorHasTag(TEXT("Role.Stair")))
        {
            ClickRoute.Cancel();
            WalkTo=Target.ImpactPoint;
            return;
        }
    }
    FName Selected=NAME_None;
    double Best=TNumericLimits<double>::Max();
    const FVector Here=SurveyPawn->GetActorLocation();
    for (const auto& Pair : Fixtures)
    {
        AActor* A=Pair.Value.Get();
        if (!A || (Mouse && A!=Target.GetActor())) continue;
        const bool Print=Paper->GetOwner()==A;
        const bool Leaf=A->ActorHasTag(TEXT("Role.Leaf"));
        FVector Where=Print ? AtRest.FindChecked(Pair.Key).GetLocation() : A->GetActorLocation();
        if (Leaf)
        {
            if (!Carry.FreeHand(Game))
            {
                const auto Grip=Crops.HandContact(*PlayerBody(),Game);
                if (!Grip.IsSet() || !Grip->Held) continue;
            }
            TArray<AActor*> Children;
            A->GetAttachedActors(Children);
            double Nearest=TNumericLimits<double>::Max();
            for (auto* Child : Children)
            {
                if (!Child->ActorHasTag(TEXT("Role.Pull"))) continue;
                const double D=FVector::Dist(Here,Child->GetActorLocation());
                if (D<Nearest) { Where=Child->GetActorLocation(); Nearest=D; }
            }
            if (Nearest==TNumericLimits<double>::Max()) continue;
        }
        else if (!Print)
        {
            if (Game.Holding() || FVector::Dist2D(Here,Where)>Game.PlayerFit.Arm+Game.PlayerFit.Hand ||
                DrawDirection(A).IsNearlyZero()) continue;
            Where.Z+=75;
        }
        // Height above the shoulder counts toward extension. A low contact
        // still requires its own authored bending pose before visual sign-off.
        const double Reach=FMath::Sqrt(FVector::DistSquared2D(Here,Where)+
            FMath::Square(FMath::Max(0.,Where.Z-(Here.Z-88+Game.PlayerFit.ShoulderZ))));
        if (Reach>=Best || Game.PlayerFit.Test(Print?Manor::PaperEdge:Manor::WoodenShaft,
            float(Reach),Game.Day,Game.Home.Player.Fatigue)!=Manor::Access::Ready) continue;
        FCollisionQueryParams Sight;
        Sight.bTraceComplex=true;
        Sight.AddIgnoredActor(SurveyPawn);
        Sight.AddIgnoredActor(A);
        if (GetWorld()->LineTraceTestByChannel(Here,Where,ECC_Visibility,Sight)) continue;
        Best=Reach;
        Selected=Pair.Key;
    }
    if (Selected.IsNone()) return;
    WalkTo.Reset();
    auto* A=Fixtures.FindChecked(Selected).Get();
    const auto& Home=AtRest.FindChecked(Selected);
    if (Paper->GetOwner()==A)
    {
        const bool Held=Game.CanReadPlan();
        if (!Held && Game.Holding()) return;
        Game.Dishes.Items[Manor::Storage::Plan].Place=Held?Manor::BowlPlace::Shelf:Manor::BowlPlace::Held;
        Paper->SetCollisionEnabled(Held?ECollisionEnabled::QueryOnly:ECollisionEnabled::NoCollision);
        if (Held) A->SetActorTransform(Home);
    }
    else AdjustFixture(Selected,A->GetActorTransform().Equals(Home,.01),false);
}

void APineveilController::SurveyView()
{
    TArray<TWeakObjectPtr<AActor>,TInlineAllocator<16>> Next;
    TArray<AActor*> Children;
    FCollisionQueryParams Query;
    Query.bTraceComplex=true;
    Query.AddIgnoredActor(SurveyPawn);
    const auto Include=[&](AActor* Part)
    {
        Query.AddIgnoredActor(Part);
        const TWeakObjectPtr<AActor> Weak(Part);
        // Never claim a piece already hidden by another system.
        if (!Part->IsHidden() || Cutaway.Contains(Weak)) Next.AddUnique(Weak);
    };
    const FVector Player=SurveyPawn->GetActorLocation();
    const FVector View=Lens->GetActorLocation()-FVector(Focus.X,Focus.Y,0);
    const auto* Watched=VisibleWatch();
    const int Subjects=Watched ? 2 : 1;
    for (int Subject=0; Subject<Subjects; ++Subject)
    for (int Slice=-1; Slice<=1; ++Slice)
    {
        const FVector Center=Subject ? Watched->GetActorLocation() : Player;
        const FVector Target=Center+FVector(0,0,Slice*62);
        for (int I=0; I<20; ++I)
        {
            FHitResult Hit;
            if (!GetWorld()->LineTraceSingleByChannel(Hit,Target,Target+View,ECC_Visibility,Query)) break;
            AActor* Piece=Hit.GetActor();
            if (!Piece) break;
            if (Piece->ActorHasTag(TEXT("Role.Canopy")))
            {
                // A canopy and its own tagged trim form one visual obstruction.
                // Sibling lamps, physical visibility and shelter queries stay independent.
                AActor* Root=Piece->GetAttachParentActor();
                if (!Root || !Root->ActorHasTag(TEXT("Role.Canopy"))) Root=Piece;
                Include(Root);
                Root->GetAttachedActors(Children,true,false);
                for (AActor* Child : Children)
                    if (IsValid(Child) && Child->ActorHasTag(TEXT("Role.Canopy"))) Include(Child);
            }
            else if (Piece->ActorHasTag(TEXT("Role.Wall")) || Piece->ActorHasTag(TEXT("Role.Sash")) ||
                     Piece->ActorHasTag(TEXT("Role.Post"))) Include(Piece);
            else Query.AddIgnoredActor(Piece);
        }
    }
    for (const auto& Weak : Cutaway)
        if (Weak.IsValid() && !Next.Contains(Weak)) Weak->SetActorHiddenInGame(false);
    for (const auto& Weak : Next)
        if (Weak.IsValid() && !Cutaway.Contains(Weak)) Weak->SetActorHiddenInGame(true);
    Cutaway.Reset(Next.Num());
    Cutaway.Append(Next);
}
