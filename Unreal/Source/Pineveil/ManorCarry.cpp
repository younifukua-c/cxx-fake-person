#include "ManorCarry.h"
#include "Engine/StaticMesh.h"
#include "Engine/SkeletalMesh.h"
#include "Components/SkeletalMeshComponent.h"
#include "Animation/AnimInstance.h"
#include "Misc/ConfigCacheIni.h"
#include "Misc/DefaultValueHelper.h"

bool FManorCarry::FItem::Ready() const
{
    auto* M=Object.Get();
    return M && M->GetOwner() && M->GetStaticMesh() && M->IsQueryCollisionEnabled() &&
        M->IsVisible() && !M->bHiddenInGame && !M->GetOwner()->IsHidden() &&
        M->GetOwner()->GetActorEnableCollision() && M->GetCollisionResponseToChannel(ECC_Visibility)==ECR_Block &&
        M->GetStaticMesh()==Source.Get() && M->GetComponentScale().Equals(FVector::OneVector);
}

bool FManorCarry::Register(AActor& Actor,FName Id)
{
    const bool Loose=Actor.ActorHasTag(TEXT("Role.Dish"));
    if (!Loose && !Actor.ActorHasTag(TEXT("Role.Table")) && !Actor.ActorHasTag(TEXT("Role.Desk")) &&
        !Actor.ActorHasTag(TEXT("Role.Storage"))) return true;
    auto* M=Cast<UStaticMeshComponent>(Actor.GetRootComponent());
    if (Id.IsNone() || Supports.Contains(Id) || Articles.Contains(Id) || !M || !M->GetStaticMesh()) return false;
    if (Loose)
    {
        if (M->GetMobility()!=EComponentMobility::Movable || Actor.GetAttachParentActor() ||
            M->IsSimulatingPhysics()) return false;
        Articles.Add(Id,M);
    }
    else Supports.Add(Id,M);
    return true;
}

bool FManorCarry::Bind(ACharacter& Player)
{
    TArray<FString> Rows,Takes;
    GConfig->GetArray(TEXT("Pineveil.N01"),TEXT("Portable"),Rows,GGameIni);
    if (Player.ActorHasTag(TEXT("Role.Keeper")))
    {
        if (Player.Tags.Num()<3 || !Player.GetMesh()) return false;
        Body=Player.GetMesh()->GetSkeletalMeshAsset();
        Animation=Player.GetMesh()->GetAnimInstance();
        GConfig->GetArray(TEXT("Pineveil.N01"),TEXT("CarryTake"),Takes,GGameIni);
    }
    TSet<FName> Bound;
    for (const auto& Row : Rows)
    {
        TArray<FString> Keys;
        int32 Slot=INDEX_NONE;
        if (Row.ParseIntoArray(Keys,TEXT(","),false)!=3 ||
            !FDefaultValueHelper::ParseInt(Keys[1],Slot) || FString::FromInt(Slot)!=Keys[1] ||
            !Manor::DishRack::Portable(Slot) || Items.Contains(Slot)) return false;
        FItem Entry;
        Entry.Id=FName(*Keys[0]);
        Entry.Origin=Entry.Base=FName(*Keys[2]);
        Entry.Object=Articles.FindRef(Entry.Id);
        if (Bound.Contains(Entry.Id) || !Entry.Object.IsValid() || !Supports.FindRef(Entry.Base).IsValid()) return false;
        Bound.Add(Entry.Id);
        const FString Asset=Entry.Object->GetStaticMesh()->GetPathName();
        Entry.Mesh=FName(*Asset);
        Entry.Source=Entry.Object->GetStaticMesh();
        Entry.Initial=Entry.Object->GetComponentTransform();
        if (!Entry.Ready()) return false;

        // Only register a vetted object/sequence pair for this keeper. A
        // similarly named montage, Table rig or sample take is insufficient.
        for (const auto& Take : Takes)
        {
            TArray<FString> Parts;
            if (Take.ParseIntoArray(Parts,TEXT(","),false)!=3) return false;
            if (Parts[0]!=Asset) continue;
            const FString Who=Player.Tags[1].ToString();
            const FString Prefix=TEXT("/Game/Pineveil/Actions/")+Who+TEXT("/AS_")+Who+TEXT("_reach_");
            if (!Entry.Take.IsNone() || !Parts[1].StartsWith(Prefix) || Parts[1].Len()!=Prefix.Len()+12) return false;
            for (const TCHAR Ch : Parts[1].Right(12)) if (!FChar::IsHexDigit(Ch)) return false;
            Entry.Take=FName(*Parts[1]);
            Entry.Hands=Parts[2]==TEXT("l") ? 1 : Parts[2]==TEXT("r") ? 2 : Parts[2]==TEXT("lr") ? 3 : 0;
            if (!Entry.Hands) return false;
        }
        Items.Add(Slot,Entry);
    }
    if (Items.Num()!=Articles.Num()) return false;
    UE_LOG(LogTemp,Display,TEXT("PINEVEIL N01 portable=%d keeperTakePairs=%d"),Items.Num(),Takes.Num());
    return true;
}

AActor* FManorCarry::HeldActor(const Manor::Session& Game) const
{
    const auto* Item=Items.Find(Game.Dishes.Held());
    return Item && Item->Object.IsValid() ? Item->Object->GetOwner() : nullptr;
}

bool FManorCarry::FreeHand(const Manor::Session& Game) const
{
    if (Busy() || Blocked) return false;
    if (!Game.Holding() || Game.CanReadPlan()) return true;
    const auto* Item=Items.Find(Game.Dishes.Held());
    if (Item) return Item->Ready() && (Item->Hands==1 || Item->Hands==2);
    return false; // the field kit supplies a separate contact snapshot
}

bool FManorCarry::Select(const FHitResult& Hit,ACharacter& Player,const Manor::Session& Game)
{
    auto* Actor=Hit.GetActor();
    auto* Mesh=Cast<UStaticMeshComponent>(Hit.GetComponent());
    if (!Actor || !Mesh || Actor->Tags.Num()<3) return false;
    const FName Id=Actor->Tags[1];
    const bool Lift=Articles.FindRef(Id).Get()==Mesh;
    const int32 Held=Game.Dishes.Held();
    if (!Lift && (!Items.Contains(Held) || Supports.FindRef(Id).Get()!=Mesh)) return false;
    if (Blocked || !Game.Playing || Game.Home.Helping || (Lift && Game.Holding())) return true;
    int32 Slot=Held;
    if (Lift)
        for (const auto& Pair : Items)
            if (Pair.Value.Object.Get()==Mesh) { Slot=Pair.Key; break; }
    const auto* Item=Items.Find(Slot);
    if (!Item || !Item->Ready() || Item->Take.IsNone())
    {
        UE_LOG(LogTemp,Display,TEXT("PINEVEIL N01 no matched keeper take for %s; no transfer"),*Id.ToString());
        return true;
    }
    FIntent Next;
    Next.Slot=Slot;
    Next.Point.Select(Player,*Mesh,Hit.ImpactPoint);
    Next.Goal=Item->Object->GetComponentTransform();
    if (!Lift)
    {
        if (Hit.ImpactNormal.Z<.995) return true;
        Next.Destination=Id;
        const auto Box=Item->Object->GetStaticMesh()->GetBoundingBox();
        const FQuat Yaw(FVector::UpVector,FMath::DegreesToRadians(Mesh->GetComponentRotation().Yaw));
        Next.Goal=FTransform(Yaw,Hit.ImpactPoint-Yaw.RotateVector(FVector(Box.GetCenter().X,Box.GetCenter().Y,Box.Min.Z)));
    }
    if (Next.Point.Approach(Player,Game,HeldActor(Game)) &&
        Rest(*Item,Lift?Item->Base:Id,Next.Goal) && Clear(*Item,Next.Goal,false))
        Intent=Next;
    return true;
}
