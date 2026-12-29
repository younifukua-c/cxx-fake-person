#include "PineveilPlay.h"
#include "ManorDecor.h"
#include "ManorStride.h"
#include "Animation/AnimSequence.h"
#include "Animation/SkeletalMeshActor.h"
#include "Camera/CameraActor.h"
#include "Camera/CameraComponent.h"
#include "Components/SkeletalMeshComponent.h"
#include "Components/StaticMeshComponent.h"
#include "CollisionQueryParams.h"
#include "CollisionShape.h"
#include "NavigationSystem.h"
#include "Components/DirectionalLightComponent.h"
#include "Components/SkyLightComponent.h"
#include "Engine/World.h"
#include "Engine/StaticMesh.h"
#include "Engine/SkeletalMesh.h"
#include "EngineUtils.h"
#include "GameFramework/Character.h"
#include "Components/CapsuleComponent.h"
#include "Materials/MaterialInterface.h"
#include "Misc/App.h"

namespace
{
void PoseActor(ASkeletalMeshActor* Actor, const Manor::Walker& Who, bool Carry, TOptional<double> FloorZ={})
{
    const auto Sample=Manor::Pose(Who,Carry);
    auto* Mesh=Actor->GetSkeletalMeshComponent();
    const double Heading=FMath::RadiansToDegrees(FMath::Atan2(Who.Facing.Y,Who.Facing.X));
    const FRotator Turn(0,Heading-Sample.Yaw,0);
    const FVector Feet(Who.Feet.X,Who.Feet.Y,FloorZ.IsSet()?FloorZ.GetValue():Manor::Height(Who.Feet));
    Actor->SetActorLocationAndRotation(Feet-Turn.RotateVector({Sample.X,Sample.Y,0}),Turn);
    const float Seconds=Sample.Frame/30.f;
    if (FMath::Abs(Mesh->GetPosition()-Seconds)<.00001f) return;
    Mesh->SetPosition(Seconds,false);
    Mesh->RefreshBoneTransforms();
}

bool PrepareBody(ASkeletalMeshActor* Body,UAnimSequence* Clip,bool CupOnly,const TArray<bool>& CupSlots)
{
    auto* Mesh=Body->GetSkeletalMeshComponent();
    Mesh->SetMobility(EComponentMobility::Movable);
    Mesh->SetCollisionEnabled(ECollisionEnabled::NoCollision);
    Mesh->SetAnimationMode(EAnimationMode::AnimationSingleNode);
    Mesh->SetAnimation(Clip);
    Mesh->Stop();
    Mesh->SetPosition(2.4f,false);
    Mesh->RefreshBoneTransforms();
    // The proxy reads the resolved material ID per LOD. INDEX_NONE skips
    // a second SectionIndex -> LODMaterialMap lookup for this final slot.
    const int32 Levels=Mesh->GetNumLODs();
    if (!Levels && FApp::CanEverRender()) return false;
    for (int32 Lod=0; Lod<Levels; ++Lod)
        for (int32 Slot=0; Slot<CupSlots.Num(); ++Slot)
        {
            const bool Show=CupSlots[Slot]==CupOnly;
            if (Mesh->IsMaterialSectionShown(Slot,Lod)==Show) continue;
            Mesh->ShowMaterialSection(Slot,INDEX_NONE,Show,Lod);
            if (Mesh->IsMaterialSectionShown(Slot,Lod)!=Show) return false;
        }
    UE_LOG(LogTemp,Display,TEXT("PINEVEIL Table mask actor=%s cupOnly=%d lods=%d"),
        *Body->GetName(),int32(CupOnly),Levels);
    Body->SetActorHiddenInGame(false);
    return true;
}
}

bool APineveilController::BindTablePreview()
{
    // Both maps still use a trial rig. Never derive the player's body,
    // dimensions or clothing from the current resident or a future replacement.
    auto* Body=LoadObject<USkeletalMesh>(nullptr,
        TEXT("/Game/Pineveil/Preview/Table_9106952c0a25/Table/SkeletalMeshes/Table.Table"));
    auto* Clip=LoadObject<UAnimSequence>(nullptr,
        TEXT("/Game/Pineveil/Preview/Table_9106952c0a25/Table/SkeletalMeshes/Table_Anim.Table_Anim"));
    if (!Body || !Clip || !Son || !Father) return false;
    if (const auto* Other=Housemate.Get(); Other && Other->GetMesh()->GetSkeletalMeshAsset()==Body)
        return false;
    // Only the verified Table import combines a person and enamel cup.
    // Use the source materials checked by daily_map.py, independent of
    // component overrides, section order and additional LOD slots.
    const auto& Materials=Body->GetMaterials();
    TArray<bool> CupSlots;
    CupSlots.Init(false,Materials.Num());
    for (const TCHAR* Surface : {TEXT("DadSurface8"),TEXT("DadSurface9"),TEXT("DadSurface10"),TEXT("DadSurface11")})
    {
        const FName Name(Surface);
        bool Found=false;
        for (int32 Slot=0; Slot<Materials.Num(); ++Slot)
        {
            const auto* Material=Materials[Slot].MaterialInterface.Get();
            if (!Material || Material->GetFName()!=Name) continue;
            CupSlots[Slot]=true;
            Found=true;
        }
        if (!Found)
        {
            UE_LOG(LogTemp,Error,TEXT("PINEVEIL Table missing material %s"),Surface);
            return false;
        }
    }
    if (!CupSlots.Contains(false)) return false;
    // This scale belongs to the measured stride in ManorStride.h, never a
    // production subject. A missing independent subject is not a family match.
    constexpr double TableScale=.88;
    const bool Keeper=InSurvey() && SurveyPawn->ActorHasTag(TEXT("Role.Keeper"));
    if (!Keeper)
    {
        Son->GetSkeletalMeshComponent()->SetSkeletalMeshAsset(Body);
        Son->SetActorScale3D(FVector(TableScale));
    }
    if (InSurvey())
    {
        Father->GetSkeletalMeshComponent()->SetSkeletalMeshAsset(Body);
        Father->SetActorScale3D(FVector(TableScale));
    }
    else
    {
        // The imported right-hand take belongs only to Table. The grip and
        // the cup section are on separate instances, so validate both.
        if (!Cup || Cup==Father || Cup->GetSkeletalMeshComponent()->GetSkeletalMeshAsset()!=Body ||
            Father->GetSkeletalMeshComponent()->GetSkeletalMeshAsset()!=Body ||
            !Son->GetSkeletalMeshComponent()->DoesSocketExist(TEXT("Hand_R")) ||
            !Cup->GetSkeletalMeshComponent()->DoesSocketExist(TEXT("EnamelCup"))) return false;
        if (!PrepareBody(Cup,Clip,true,CupSlots)) return false;
    }
    if (!PrepareBody(Father,Clip,false,CupSlots)) return false;
    if (Keeper)
    {
        Son->SetActorHiddenInGame(true);
        Son->GetSkeletalMeshComponent()->SetCollisionEnabled(ECollisionEnabled::NoCollision);
        return true;
    }
    if (!PrepareBody(Son,Clip,false,CupSlots)) return false;
    UE_LOG(LogTemp,Display,TEXT("PINEVEIL player rig=Table preview only"));
    return true;
}

USkeletalMeshComponent* APineveilController::PlayerBody() const
{
    if (InSurvey() && SurveyPawn->ActorHasTag(TEXT("Role.Keeper"))) return SurveyPawn->GetMesh();
    return Son->GetSkeletalMeshComponent();
}

bool APineveilController::SurveySight(double Height) const
{
    return SurveySight(*SurveyResident,Height);
}

bool APineveilController::SurveySight(const ACharacter& Person,double Height) const
{
    if (Person.IsHidden() || PrivateWashUser()==&Person) return false;
    if (&Person!=SurveyResident.Get() && (&Person!=Housemate.Get() ||
        !Person.GetMesh() || !Person.GetMesh()->IsVisible())) return false;
    FCollisionQueryParams Ray;
    Ray.bTraceComplex=true;
    Ray.AddIgnoredActor(SurveyPawn);
    Ray.AddIgnoredActor(&Person);
    const FVector OffsetZ(0,0,Height);
    return !GetWorld()->LineTraceTestByChannel(SurveyPawn->GetActorLocation()+OffsetZ,
        Person.GetActorLocation()+OffsetZ,ECC_Visibility,Ray);
}

void APineveilController::SurveyPose()
{
    UpdateDaylight();
    const auto Foot=[](const ACharacter* Who)
    {
        return Who->GetActorLocation().Z-Who->GetCapsuleComponent()->GetScaledCapsuleHalfHeight();
    };
    // Match the carried state, never the current camera. The Table stance
    // remains a preview and does not establish hand or finger contact.
    if (SurveyPawn->ActorHasTag(TEXT("Role.Keeper")))
        SurveyPawn->SetActorRotation(FVector(Game.Player.Facing.X,Game.Player.Facing.Y,0).Rotation());
    else PoseActor(Son,PlayerMotion.ForPose(Game.Player),Game.Holding(),TOptional<double>(Foot(SurveyPawn)));
    if (Game.CanReadPlan()) ShowPlan();
    SurveyVisible=PrivateWashUser()!=SurveyResident.Get() && SurveySight(70);
    if (Game.Watching && !WatchTarget.IsValid()) WatchResident(nullptr);
    const auto* Other=Housemate.Get();
    HousemateVisible=Other && SurveySight(*Other,70);
    Father->SetActorHiddenInGame(!SurveyVisible);
    if (SurveyVisible)
        PoseActor(Father,ResidentMotion.ForPose(Game.Father),Game.Dishes.Loan()>=0,TOptional<double>(Foot(SurveyResident)));
}

bool APineveilController::BindStage()
{
    UWorld* World=GetWorld();
    AActor* Fixture=nullptr;
    AActor* Basin=nullptr;
    AActor* Store=nullptr;
    AActor* Dining=nullptr;
    AActor* Seat=nullptr;
    AActor* Lounge=nullptr;
    AActor* Rail=nullptr;
    AActor* Kitchen=nullptr;
    int32 Bedrooms=0;
    bool ServiceBay=false, Chest=false;
    for (TActorIterator<AActor> It(World); It; ++It)
    {
        AActor* Part=*It;
        const bool Main=Part->ActorHasTag(TEXT("Main_bedroom"));
        if (Main || Part->ActorHasTag(TEXT("Second_bedroom")))
        {
            auto* Mesh=Part->FindComponentByClass<UStaticMeshComponent>();
            auto* Fitted=Main ? LoadObject<UStaticMesh>(nullptr,
                TEXT("/Game/Pineveil/Daily/Furniture/Fitted_Main_bedroom.Fitted_Main_bedroom"))
                : LoadObject<UStaticMesh>(nullptr,
                TEXT("/Game/Pineveil/Daily/Furniture/Fitted_Second_bedroom.Fitted_Second_bedroom"));
            if (!Mesh || !Fitted) return false;
            Mesh->SetMobility(EComponentMobility::Movable);
            Mesh->SetStaticMesh(Fitted);
            if (Mesh->GetStaticMesh()!=Fitted || !Mesh->IsQueryCollisionEnabled()) return false;
            Bedrooms|=Main?1:2;
        }
        if (Part->ActorHasTag(TEXT("crate")))
        {
            auto* Mesh=Part->FindComponentByClass<UStaticMeshComponent>();
            if (Chest || !Mesh || !Mesh->IsQueryCollisionEnabled()) return false;
            Mesh->SetMobility(EComponentMobility::Movable);
            const auto Shift=Manor::Storage::CrateShift;
            Part->AddActorWorldOffset(FVector(Shift.X,Shift.Y,0));
            Chest=true;
        }
        if (Part->ActorHasTag(TEXT("Store_partition")))
        {
            auto* Mesh=Part->FindComponentByClass<UStaticMeshComponent>();
            auto* Trimmed=LoadObject<UStaticMesh>(nullptr,
                TEXT("/Game/Pineveil/Daily/Furniture/Fitted_Store_partition.Fitted_Store_partition"));
            if (!Mesh || !Trimmed) return false;
            Mesh->SetMobility(EComponentMobility::Movable);
            Mesh->SetStaticMesh(Trimmed);
            ServiceBay=Mesh->GetStaticMesh()==Trimmed && Mesh->IsQueryCollisionEnabled();
        }
        if (Part->ActorHasTag(TEXT("Farmhouse_kitchen"))) Kitchen=Part;
        if (Part->ActorHasTag(TEXT("Water_closet"))) Fixture=Part;
        if (Part->ActorHasTag(TEXT("Washstand"))) Basin=Part;
        if (Part->ActorHasTag(TEXT("Store_shelves"))) Store=Part;
        if (Part->ActorHasTag(TEXT("dining"))) Dining=Part;
        if (Part->ActorHasTag(TEXT("dining_east"))) Seat=Part;
        if (Part->ActorHasTag(TEXT("sofa"))) Lounge=Part;
        if (Part->ActorHasTag(TEXT("Landing"))) Rail=Part;
        if (Part->ActorHasTag(TEXT("Cloudbreak"))) Sun=Part->FindComponentByClass<UDirectionalLightComponent>();
        if (Part->ActorHasTag(TEXT("AutumnSky"))) Sky=Part->FindComponentByClass<USkyLightComponent>();
        if (Part->ActorHasTag(TEXT("Manor"))) Lens=Cast<ACameraActor>(Part);
        if (Part->ActorHasTag(TEXT("Father_Table"))) Father=Cast<ASkeletalMeshActor>(Part);
        if (Part->ActorHasTag(TEXT("Table_Cup"))) Cup=Cast<ASkeletalMeshActor>(Part);
        if (Part->ActorHasTag(TEXT("FarmhouseFront"))) Front=Part;
        if (Part->ActorHasTag(TEXT("Cutaway_sill"))) SillTrim=Part;
        if (Part->ActorHasTag(TEXT("Oak_floor")) || Part->ActorHasTag(TEXT("Entry_porch")) ||
            Part->ActorHasTag(TEXT("Estate_soil")) || Part->ActorHasTag(TEXT("Courtyard_setts")) ||
            Part->ActorHasTag(TEXT("Tiled_floor")) || Part->ActorHasTag(TEXT("Landing")))
        {
            TInlineComponentArray<UStaticMeshComponent*> Meshes(Part);
            for (auto* Mesh : Meshes) if (Mesh->IsQueryCollisionEnabled()) Supports.Add(Mesh);
        }
    }
    if (Bedrooms!=3 || !Lens || !Father || !Cup || !Front || !SillTrim || !Sun || !Sky) return false;
    Son=World->SpawnActor<ASkeletalMeshActor>();
    if (!BindTablePreview()) return false;
    if (!Dining || !ManorDecor::FinishRoom(World,Dining)) return false;
    // Resolve after the chairs have been drawn out, before checking support.
    // These fitted parts currently use level, full-size meshes. Reject an
    // incompatible import instead of pretending its original contacts fit.
    auto BindPart=[](const AActor* Actor,Manor::Frame2& Out)
    {
        const auto* Part=Actor ? Actor->FindComponentByClass<UStaticMeshComponent>() : nullptr;
        if (!Part || !Part->GetStaticMesh()) return false;
        const auto& Pose=Part->GetComponentTransform();
        const auto P=Pose.GetLocation(), U=Pose.GetUnitAxis(EAxis::X);
        if (Pose.ContainsNaN() || !Pose.GetScale3D().Equals(FVector::OneVector,.001) ||
            !Pose.GetUnitAxis(EAxis::Z).Equals(FVector::UpVector,.001) || FMath::Abs(P.Z)>.1) return false;
        Out={{float(P.X),float(P.Y)},{float(U.X),float(U.Y)}};
        return true;
    };
    if (!BindPart(Dining,Installed.Dining) || !BindPart(Seat,Installed.Chair) ||
        !BindPart(Lounge,Installed.Lounge) || !BindPart(Kitchen,Installed.Counter) ||
        !BindPart(Store,Installed.Store) || !BindPart(Fixture,Installed.Sanitary)) return false;
    Game.Map.Mounted=&Installed;
    if (!ServiceBay || !Chest || !BuildDresser(Store,Dining) || !BindCleaning()) return false;
    Sun->SetMobility(EComponentMobility::Movable);
    Sky->SetMobility(EComponentMobility::Movable);
    DoorLeaf=ManorDecor::InstallDoor(World);
    if (!DoorLeaf) return false;
    TInlineComponentArray<UStaticMeshComponent*> EntryParts(DoorLeaf);
    for (auto* Part : EntryParts)
        if (Part->ComponentHasTag(TEXT("OakThreshold"))) Supports.Add(Part);
    BindPassages(Kitchen);
    BindToilet(Fixture,Basin);
    if (!BuildScreens(Rail)) return false;
    if (!Game.Bath.Available)
        UE_LOG(LogTemp,Warning,TEXT("PINEVEIL Water_closet or supported approach unavailable"));
    Lens->GetRootComponent()->SetMobility(EComponentMobility::Movable);
    Lens->GetCameraComponent()->SetProjectionMode(ECameraProjectionMode::Orthographic);
    Lens->GetCameraComponent()->SetConstraintAspectRatio(false);
    bAutoManageActiveCameraTarget=false;
    SetViewTarget(Lens);
    return true;
}

void APineveilController::BindToilet(AActor* Fixture,AActor* Basin)
{
    if (!Fixture) return;
    const auto Junction=Game.Map.Parts().Junction();
    Game.Bath.Junction=Junction;
    using Manor::Washroom;
    FVector Extent;
    Fixture->GetActorBounds(false,ToiletCenter,Extent);
    auto Access=[](AActor* Actor,Manor::Point& Result)
    {
        auto* Part=Actor->FindComponentByClass<UStaticMeshComponent>();
        if (!Part || !Part->GetStaticMesh()) return false;
        const auto Box=Part->GetStaticMesh()->GetBounds();
        const auto Local=Washroom::Approach(float(Box.Origin.X),float(Box.Origin.Y+Box.BoxExtent.Y));
        const auto P=Part->GetComponentTransform().TransformPosition({Local.X,Local.Y,0});
        Result={float(P.X),float(P.Y)};
        return true;
    };
    Manor::Point Stand;
    if (!Access(Fixture,Stand)) return;
    if (Manor::Outside(Stand) || Extent.IsNearlyZero()) return;
    const FVector From(Junction.X,Junction.Y,Washroom::CenterHeight);
    const FVector To(Stand.X,Stand.Y,Washroom::CenterHeight);
    const auto Shape=FCollisionShape::MakeCapsule(Washroom::Radius,Washroom::HalfHeight);
    const FCollisionQueryParams Query(SCENE_QUERY_STAT(PineveilToilet),true);
    if (GetWorld()->SweepTestByChannel(From,To,FQuat::Identity,ECC_Visibility,Shape,Query)) return;
    for (int I=0; I<=Washroom::Intervals; ++I)
        if (!Supported(Junction+(Stand-Junction)*(float(I)/Washroom::Intervals))) return;
    Game.Bath.Stand=Stand;
    Game.Bath.Available=true;
    if (!Basin) return;
    Basin->GetActorBounds(false,BasinCenter,Extent);
    Manor::Point Sink;
    if (!Access(Basin,Sink)) return;
    if (Extent.IsNearlyZero() || Manor::Outside(Sink)) return;
    const FVector End(Sink.X,Sink.Y,Washroom::CenterHeight);
    for (const auto Origin : {Junction,Stand})
    {
        const FVector Begin(Origin.X,Origin.Y,Washroom::CenterHeight);
        if (GetWorld()->SweepTestByChannel(Begin,End,FQuat::Identity,ECC_Visibility,Shape,Query)) return;
        for (int I=0; I<=Washroom::Intervals; ++I)
            if (!Supported(Origin+(Sink-Origin)*(float(I)/Washroom::Intervals))) return;
    }
    Game.Bath.Basin=Sink;
    Game.Bath.HasBasin=true;
}

FVector APineveilController::HandlePosition() const
{
    return DoorLeaf->GetActorTransform().TransformPosition({Manor::Entry::Knob,Manor::Outside(Game.Player.Feet)?7.:-7.,94});
}

void APineveilController::UpdateDaylight()
{
    // The Dusk key is calibrated at 09:00 on day one. Keep the original
    // bearing at that instant and move both light sources with simulation time.
    const auto Arc=Manor::SunAt(Game.Day,Game.Minute);
    const float Phase=FMath::Clamp(Arc.FromNoon,-1.15f,1.15f);
    const float Elevation=FMath::Cos(Phase*HALF_PI)*Arc.PeakRadians;
    const float Direct=FMath::SmoothStep(0.f,.32f,Elevation);
    const float Ambient=FMath::SmoothStep(-.105f,.15f,Elevation);
    Sun->SetWorldRotation(FRotator(-FMath::RadiansToDegrees(Elevation),MorningYaw+90.*(Phase+6./11.),0));
    Sun->SetIntensity(KeyLux*Direct);
    Sky->SetIntensity(AmbientScale*(1.f+5.f*Ambient)/6.f);
}

void APineveilController::SyncStage()
{
    UpdateDaylight();
    PoseActor(Father,Game.Father,Game.Dishes.Loan()>=0);
    PoseActor(Son,Game.Player,Game.Holding());
    ShowDishes();
    ShowCleaning();
    const bool Inside=!Manor::Outside(Game.Player.Feet);
    Father->SetActorHiddenInGame(!Game.Visible());
    Front->SetActorHiddenInGame(Inside);
    ShowScreens();
    SillTrim->SetActorHiddenInGame(!Inside);
    const auto Axis=Manor::Entry::Along;
    const double Closed=FMath::RadiansToDegrees(FMath::Atan2(Axis.Y,Axis.X));
    DoorLeaf->SetActorRotation(FRotator(0,Closed-90*Game.Opening,0));
    // A single enamel mesh persists throughout pickup, transport and release.
    // Use its base socket, not the import pivot two rooms away.
    auto* Part=Cup->GetSkeletalMeshComponent();
    FVector Base(Game.Cup.X,Game.Cup.Y,Game.Location==Manor::Place::Tabletop ?
        Manor::TableHeight : Game.Location==Manor::Place::Kitchen ? Manor::DrainHeight : Manor::Height(Game.Cup));
    const bool Held=Game.Location==Manor::Place::Hand;
    Cup->SetActorHiddenInGame(!Held && (Manor::Outside(Game.Cup)!=Manor::Outside(Game.Player.Feet) || !Game.Sees(Game.Cup)));
    double Yaw=122.4;
    if (Held)
    {
        Yaw=FMath::RadiansToDegrees(FMath::Atan2(Game.Player.Facing.Y,Game.Player.Facing.X))+208.6;
        const auto Hand=Son->GetSkeletalMeshComponent()->GetSocketLocation(TEXT("Hand_R"));
        Base=Hand-FRotator(0,Yaw,0).RotateVector({-8.645,-5.779,3.824});
    }
    Cup->SetActorRotation(FRotator(0,Yaw,0));
    Cup->AddActorWorldOffset(Base-Part->GetSocketLocation(TEXT("EnamelCup")));
}

bool APineveilController::ScreenAt(Manor::Point Where,float Z,FVector2D& Pixel) const
{
    return ProjectWorldLocationToScreen(FVector(Where.X,Where.Y,Z),Pixel);
}

// Verify the destination against this level's actual transformed floor.
// Roof, cutaway walls and the two actors cannot steal the trace. Zoom uses
// the unconstrained camera ray, so a cursor over a roof stays anchored.
bool APineveilController::Supported(Manor::Point Target) const
{
    const FVector Center(Target.X,Target.Y,Manor::Height(Target));
    const FVector Vertical(0,0,24);
    const FCollisionQueryParams Query(SCENE_QUERY_STAT(PineveilFloor),true);
    for (UStaticMeshComponent* Surface : Supports)
    {
        FHitResult Hit;
        if (!IsValid(Surface)) continue;
        const auto* Owner=Surface->GetOwner();
        // Soil lies under the house. It must not bridge missing boards.
        const bool Interior=Owner->ActorHasTag(TEXT("Oak_floor")) || Owner->ActorHasTag(TEXT("Tiled_floor"));
        if (Surface->ComponentHasTag(TEXT("OakThreshold")))
        {
            if (!Manor::Entry::Threshold(Target)) continue;
        }
        else if (Manor::Outside(Target)==Interior) continue;
        if (!Surface->LineTraceComponent(Hit,Center+Vertical,Center-Vertical,Query)) continue;
        if (Hit.ImpactNormal.Z<.65f) continue;
        // Do not generate navigation on demand or silently snap through a wall.
        const auto* Nav=UNavigationSystemV1::GetCurrent(GetWorld());
        const auto* Data=Nav ? Nav->GetDefaultNavDataInstance() : nullptr;
        if (!Data) return true;
        FNavLocation Location;
        return Nav->ProjectPointToNavigation(Hit.ImpactPoint,Location,FVector(2,2,24),Data) &&
            FVector::DistSquared2D(Location.Location,Hit.ImpactPoint)<=4.;
    }
    return false;
}

bool APineveilController::FloorAt(FVector2D Screen,Manor::Point& P) const
{
    FVector Start,Dir;
    if (!DeprojectScreenPositionToWorld(Screen.X,Screen.Y,Start,Dir) || Dir.Z>=-.01) return false;
    double Height=0;
    for (int I=0; I<4; ++I)
    {
        const FVector Hit=Start+Dir*((Height-Start.Z)/Dir.Z);
        P={float(Hit.X),float(Hit.Y)};
        Height=Manor::Height(P);
    }
    return true;
}

void APineveilController::ResetLens()
{
    DesiredOrbit=0;
    Zoom=1.54f;
    Offset=FVector2D::ZeroVector;
}

void APineveilController::Aim(float Dt)
{
    const float Weight=1.f-FMath::Exp(-7.f*Dt);
    Orbit+=FMath::FindDeltaAngleDegrees(Orbit,DesiredOrbit)*Weight;
    const auto P=Game.Player.Feet;
    FVector2D Target(P.X,P.Y);
    const auto* Watched=InSurvey() ? VisibleWatch() : nullptr;
    if (Watched)
    {
        Obscured=0;
        const auto At=Watched->GetActorLocation();
        Target={At.X,At.Y};
    }
    else if (!InSurvey() && Game.Watching && Game.Visible())
    {
        Obscured=0;
        Target={Game.Father.Feet.X,Game.Father.Feet.Y};
    }
    else if (Game.Watching && (Obscured+=Dt)<.8f)
        Target=Focus-Offset;
    if (Game.Playing) Focus+=(Target+Offset-Focus)*Weight;
    const FVector Center(Focus.X,Focus.Y,0);
    const FVector Eye=Center+FRotator(0,Orbit,0).RotateVector({0,3555.294,1832.961});
    Lens->SetActorLocationAndRotation(Eye,(Center-Eye).Rotation());
    Lens->GetCameraComponent()->SetOrthoWidth(1337.6f/Zoom);
}
