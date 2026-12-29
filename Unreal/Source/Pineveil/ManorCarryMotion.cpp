#include "PineveilPlay.h"
#include "Animation/AnimInstance.h"
#include "Animation/AnimMontage.h"
#include "Animation/AnimSequence.h"
#include "Components/SkeletalMeshComponent.h"
#include "Engine/SkeletalMesh.h"
#include "UObject/Package.h"

bool APineveilController::CarryTarget(FName& Item,FName& Take,FTransform& Goal,float& MassKg,
    bool& Held,bool& Placing) const
{
    return InSurvey() && Carry.Target(Game,Item,Take,Goal,MassKg,Held,Placing);
}

bool FManorCarry::Target(const Manor::Session& Game,FName& Item,FName& Take,FTransform& Goal,
    float& MassKg,bool& Held,bool& Placing) const
{
    const int32 Slot=Intent.IsSet() ? Intent->Slot : Game.Dishes.Held();
    const auto* Bound=Items.Find(Slot);
    if (!Bound || !Bound->Ready() || Bound->Take.IsNone()) return false;
    Item=Bound->Id;
    Take=Bound->Take;
    Held=Game.Dishes.Held()==Slot;
    Placing=Held && Intent.IsSet();
    MassKg=Held ? Manor::Storage::Grip(Slot).MassKg : 0;
    // No feedback loop from a carried article to the wrists. The locomotion
    // layer stays free while the upper-body slot maintains the loaded pose.
    Goal=Intent.IsSet() ? Intent->Goal : FTransform::Identity;
    return true;
}

bool FManorCarry::Aligned(const FTransform& Pose,const FTransform& Target)
{
    return Pose.IsValid() && Target.IsValid() &&
        FVector::Dist(Pose.GetLocation(),Target.GetLocation())<=.35 &&
        Pose.GetRotation().AngularDistance(Target.GetRotation())<=FMath::DegreesToRadians(2.);
}

bool FManorCarry::Wrist(const FItem& Item,const ACharacter& Player,FTransform& World,
    bool& Attached,bool& Released) const
{
    auto* Mesh=Player.GetMesh();
    if (!Player.ActorHasTag(TEXT("Role.Keeper")) || Item.Take.IsNone() || !Item.Hands ||
        Player.IsHidden() || !Mesh || Mesh->bHiddenInGame || !Mesh->IsVisible() ||
        !Body.IsValid() || Mesh->GetSkeletalMeshAsset()!=Body.Get() ||
        !Animation.IsValid() || Mesh->GetAnimInstance()!=Animation.Get()) return false;
    auto* Anim=Mesh->GetAnimInstance();
    const auto* Montage=Anim ? Anim->GetCurrentActiveMontage() : nullptr;
    if (!Montage || Montage->SlotAnimTracks.Num()!=1) return false;
    const auto* Segment=Montage->SlotAnimTracks[0].AnimTrack.GetSegmentAtTime(Anim->Montage_GetPosition(Montage));
    const auto* Clip=Segment ? Cast<UAnimSequence>(Segment->GetAnimReference().Get()) : nullptr;
    if (!Clip || Clip->GetOutermost()->GetFName()!=Item.Take ||
        Clip->GetSkeleton()!=Mesh->GetSkeletalMeshAsset()->GetSkeleton()) return false;
    float Grip=0,Link=0;
    if (!Anim->GetCurveValue(TEXT("PV_grip"),Grip) || !Anim->GetCurveValue(TEXT("PV_attached"),Link) ||
        !FMath::IsFinite(Link) || !FMath::IsFinite(Grip) || Grip<0 || Grip>1.001f) return false;
    if (Link<-.001f || Link>1.001f) return false;
    Attached=Link>=.999f && Grip>=.999f;
    Released=Link<=.001f && Grip<.99f;
    static const FName Keys[2][7]={
        {TEXT("PV_objectInHand_l_X"),TEXT("PV_objectInHand_l_Y"),TEXT("PV_objectInHand_l_Z"),
         TEXT("PV_objectInHand_l_QX"),TEXT("PV_objectInHand_l_QY"),TEXT("PV_objectInHand_l_QZ"),TEXT("PV_objectInHand_l_QW")},
        {TEXT("PV_objectInHand_r_X"),TEXT("PV_objectInHand_r_Y"),TEXT("PV_objectInHand_r_Z"),
         TEXT("PV_objectInHand_r_QX"),TEXT("PV_objectInHand_r_QY"),TEXT("PV_objectInHand_r_QZ"),TEXT("PV_objectInHand_r_QW")}
    };
    bool First=true;
    for (int Side=0; Side<2; ++Side)
    {
        if (!(Item.Hands & (1<<Side)))
        {
            float Extra=0;
            for (const auto Key : Keys[Side]) if (Anim->GetCurveValue(Key,Extra)) return false;
            continue;
        }
        const FName Bone(Side?TEXT("hand_r"):TEXT("hand_l"));
        if (Mesh->GetBoneIndex(Bone)==INDEX_NONE) return false;
        float V[7];
        for (int I=0; I<7; ++I)
        {
            if (!Anim->GetCurveValue(Keys[Side][I],V[I]) || !FMath::IsFinite(V[I])) return false;
        }
        const FQuat Rotation(V[3],V[4],V[5],V[6]);
        if (!Rotation.IsNormalized()) return false;
        const auto Pose=FTransform(Rotation,FVector(V[0],V[1],V[2]))*Mesh->GetSocketTransform(Bone);
        if (!Pose.IsValid() || !Pose.GetScale3D().Equals(FVector::OneVector,.001) ||
            (!First && !Aligned(Pose,World))) return false;
        if (First) World=Pose;
        First=false;
    }
    return !First;
}

bool FManorCarry::Reach(ACharacter& Player,const Manor::Session& Game,const FItem& Item) const
{
    for (int Side=0; Side<2; ++Side)
    {
        if (!(Item.Hands & (1<<Side))) continue;
        const FName Joint(Side?TEXT("upperarm_r"):TEXT("upperarm_l"));
        if (Player.GetMesh()->GetBoneIndex(Joint)==INDEX_NONE) return false;
        const auto Shoulder=Player.GetMesh()->GetSocketLocation(Joint);
        const auto Stretch=FVector::Dist(Shoulder,Intent->Point.Touch);
        if (!Intent->Point.Contact(Player,Game,HeldActor(Game),&Shoulder) ||
            Game.PlayerFit.Test(Manor::Storage::Grip(Intent->Slot),float(Stretch),Game.Day,
                Game.Home.Player.Fatigue)!=Manor::Access::Ready) return false;
    }
    return true;
}

bool FManorCarry::Advance(ACharacter& Player,Manor::Session& Game,float Dt)
{
    const int32 Held=Game.Dishes.Held();
    auto* Carried=Items.Find(Held);
    if (Intent.IsSet())
    {
        const bool Lift=Intent->Destination.IsNone();
        if ((Intent->Remaining-=Dt)<=0 || Game.Home.Helping || !Game.Playing ||
            (Lift ? Game.Holding() : Held!=Intent->Slot) ||
            !Intent->Point.Approach(Player,Game,HeldActor(Game))) Cancel();
    }
    if (!Carried && !Intent.IsSet()) return true;
    const int32 Slot=Carried ? Held : Intent->Slot;
    auto& Item=Items.FindChecked(Slot);
    FTransform Pose;
    bool Attached=false,Released=false;
    const bool Valid=Item.Ready() && Wrist(Item,Player,Pose,Attached,Released);
    if (!Carried)
    {
        if (!Valid || !Attached) return true;
        const auto Origin=Item.Object->GetComponentTransform();
        const bool Contact=Aligned(Pose,Origin) && Reach(Player,Game,Item);
        const bool Supported=Rest(Item,Item.Base,Origin) && Clear(Item,Origin,false);
        if (!Game.Dishes.Transfer(Slot,true,Item.Base==Item.Origin,Contact,Supported))
        {
            Cancel();
            return true;
        }
        Item.Base=NAME_None;
        SafePlayer=Player.GetActorTransform();
        Cancel();
        return true;
    }
    const bool Landing=Valid && !Attached && Intent.IsSet() && Aligned(Pose,Intent->Goal) &&
        Reach(Player,Game,Item) && Rest(Item,Intent->Destination,Intent->Goal);
    const bool Release=Landing && Released;
    if (Valid && (Attached || Landing))
    {
        const auto& Next=Landing ? Intent->Goal : Pose;
        if (Clear(Item,Next,true) && Item.Object->GetOwner()->SetActorTransform(Next))
        {
            SafePlayer=Player.GetActorTransform();
            Blocked=false;
            if (Release)
            {
                if (Game.Dishes.Transfer(Held,false,Intent->Destination==Item.Origin,Release,Landing))
                    Item.Base=Intent->Destination;
                Cancel();
            }
            return true;
        }
    }
    // Stop at the last valid pair of poses. A lost animation, obstruction
    // or cancelled release is never a drop, a return or a new grant.
    Cancel();
    Blocked=true;
    Player.GetCharacterMovement()->StopMovementImmediately();
    Player.ConsumeMovementInputVector();
    if (!Player.GetActorTransform().Equals(SafePlayer,.001)) Player.SetActorTransform(SafePlayer,true);
    const auto At=Player.GetActorLocation(),Facing=Player.GetActorForwardVector();
    Game.Player.Feet={float(At.X),float(At.Y)};
    Game.Player.Facing={float(Facing.X),float(Facing.Y)};
    Game.Player.Moving=false;
    return false;
}
