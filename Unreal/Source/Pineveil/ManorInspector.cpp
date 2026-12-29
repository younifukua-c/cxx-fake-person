#include "PineveilPlay.h"
#if !UE_BUILD_SHIPPING
#include "Components/PointLightComponent.h"
#include "Components/SkeletalMeshComponent.h"
#include "Engine/Engine.h"
#include "Engine/PointLight.h"
#include "Engine/World.h"
#include "EngineUtils.h"
#include "HAL/IConsoleManager.h"
#include "Animation/SkeletalMeshActor.h"

namespace
{
TAutoConsoleVariable<int32> InspectHouse(TEXT("Pineveil.Survey"),0,
    TEXT("1: inspect the live hit, pose and nearest point light. Development only."));
}

// The sheet on the shelf is immutable. Read components directly here, with no
// second copy of the layout, changes to focus, or writes to the player's slot.
void APineveilController::InspectScene(AHUD& Hud,float W,float Scale) const
{
    if (!InspectHouse.GetValueOnGameThread()) return;
    FHitResult Hit;
    if (!GetHitResultUnderCursorByChannel(UEngineTypes::ConvertToTraceType(ECC_Visibility),true,Hit)) return;
    auto* Target=Hit.GetComponent();
    if (!Target) return;
    const FVector At=Hit.ImpactPoint;
    TArray<FString> Rows;
    Rows.Add(FString::Printf(TEXT("PV   /   %s   ·   cm"),*GetNameSafe(Hit.GetActor()).Left(36)));
    Rows.Add(TEXT("落点   ")+At.ToString());
    Rows.Add(TEXT("世界包围盒   ")+(Target->Bounds.BoxExtent*2).ToString());
    Rows.Add(TEXT("法线   ")+Hit.ImpactNormal.ToString());
    if (SurveyResident)
    {
        Rows.Add(TEXT("住户  ")+ResidentRoute.Summary());
        Rows.Add(TEXT("点地  ")+ClickRoute.Summary());
        Rows.Add(FString::Printf(TEXT("查找 %s    末次定位 %.1f    站位 %.0f %.0f    暂停至 %.1f"),
            *ErrandItemId.ToString(),ResidentRecall.Witnessed,double(ResidentRecall.Site.Stop.X),
            double(ResidentRecall.Site.Stop.Y),ResidentRecall.AttendUntil));
    }
    if (Yard.IsSet())
    {
        const auto Air=Manor::Outdoors(WorldSeed,Game.Day).At(Game.Minute);
        Rows.Add(FString::Printf(TEXT("室外  %.1f °C    湿度 %.0f%%    雨 %.2f"),
            Air.Degrees,100*Air.Humidity,Air.Rain));
        Rows.Add(FString::Printf(TEXT("地表 %.3f    水箱 %.1f L    水槽 %.1f L"),
            Yard->SurfaceWetness,Yard->Cistern,Yard->Trough));
        if (SurveyPawn && SurveyResident)
        {
            auto Foot=[](const TOptional<double>& Amount) {
                return Amount.IsSet() ? FString::Printf(TEXT("%.3f"),Amount.GetValue()) : FString(TEXT("—"));
            };
            Rows.Add(FString::Printf(TEXT("承托土面水膜    主角 %s    住户 %s"),*Foot(Garden.PlayerFilm),*Foot(Garden.ResidentFilm)));
        }
        Rows.Add(FString::Printf(TEXT("结算分钟 %lld    鸡龄 %d 天    栏粮 %.2f"),
            Yard->Through,Yard->Bird.AgeDays,Yard->Grain));
    }
    Rows.Add(FString::Printf(TEXT("偏航  %.1f°    查询碰撞  %d"),Target->GetComponentRotation().Yaw,
        int32(Target->IsQueryCollisionEnabled())));
    auto Body=[&](const TCHAR* Who,ASkeletalMeshActor* Subject,const Manor::Walker& Actor)
    {
        if (!Subject) return;
        auto* Mesh=Subject==Son.Get() ? PlayerBody() : Subject->GetSkeletalMeshComponent();
        if (!Mesh) return;
        Rows.Add(FString::Printf(TEXT("%s    脚点  %.1f, %.1f    朝向  %.2f, %.2f    %s"),
            Who,Actor.Feet.X,Actor.Feet.Y,Actor.Facing.X,Actor.Facing.Y,Actor.Moving?TEXT("移动"):TEXT("停步")));
        const auto Contact=Crops.HandContact(*Mesh,Game);
        const FName Bone=Contact.IsSet() ? Contact->Hand : FName(TEXT("Hand_R"));
        if (Contact.IsSet())
        {
            Rows.Add(FString::Printf(TEXT("手持负重  %.3f kg"),Contact->LoadKg()));
            if (Contact->TargetWorld.IsSet())
                Rows.Add(TEXT("握点目标  ")+Contact->TargetWorld->GetLocation().ToString());
        }
        if (Mesh->DoesSocketExist(Bone))
        {
            const FVector Palm=Mesh->GetSocketLocation(Bone);
            FVector Closest;
            const float Gap=Target->GetClosestPointOnCollision(Palm,Closest);
            Rows.Add(Bone.ToString()+TEXT("   ")+Palm.ToString());
            Rows.Add(Gap>0 ? FString::Printf(TEXT("手部至简单碰撞体  %.2f cm"),Gap) :
                TEXT("接触距离未解出或已在体内"));
        }
    };
    Body(TEXT("主角"),Son.Get(),Game.Player);
    Body(TEXT("住户"),Father.Get(),Game.Father);
    UPointLightComponent* Near=nullptr;
    double Best=0;
    for (TActorIterator<APointLight> It(GetWorld()); It; ++It)
    {
        auto* Light=It->FindComponentByClass<UPointLightComponent>();
        if (!Light || !Light->IsVisible()) continue;
        const double D=FVector::DistSquared(At,Light->GetComponentLocation());
        if (!Near || D<Best) { Near=Light; Best=D; }
    }
    if (Near)
    {
        Rows.Add(TEXT("最近灯具   ")+Near->GetOwner()->GetName());
        Rows.Add(FString::Printf(TEXT("强度  %.2f cd    衰减半径  %.1f    投影  %d"),
            Near->Intensity,Near->AttenuationRadius,int32(Near->CastShadows)));
    }
    const float X=W-476*Scale,Y=92*Scale;
    Hud.DrawRect(FLinearColor(.009f,.019f,.021f,.93f),X,Y,456*Scale,(Rows.Num()*22+22)*Scale);
    for (int32 I=0; I<Rows.Num(); ++I)
        Hud.DrawText(Rows[I],I==0?FLinearColor(.94f,.77f,.48f):FLinearColor::White,
            X+12*Scale,Y+(11+I*22)*Scale,GEngine->GetLargeFont(),Scale*.63f);
}
#endif
