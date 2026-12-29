#pragma once

#include "CoreMinimal.h"
#include "InputCoreTypes.h"
#include "GameFramework/GameModeBase.h"
#include "GameFramework/HUD.h"
#include "GameFramework/PlayerController.h"
#include "ManorSession.h"
#include "ManorStride.h"
#include "ManorEcology.h"
#include "ManorFrame.h"
#include "ManorNavigation.h"
#include "ManorRecollection.h"
#include "ManorResidentShift.h"
#include "ManorPenStation.h"
#include "ManorGround.h"
#include "ManorCropStation.h"
#include "ManorCarry.h"
#include "PineveilPlay.generated.h"

class ACharacter;
class ACameraActor;
class ASkeletalMeshActor;
class UDirectionalLightComponent;
class USkyLightComponent;
class UStaticMeshComponent;
class UTexture2D;

UCLASS()
class APineveilMode : public AGameModeBase
{
    GENERATED_BODY()
public:
    APineveilMode();
};

UCLASS()
class APineveilController : public APlayerController
{
    GENERATED_BODY()
public:
    virtual void BeginPlay() override;
    virtual void PlayerTick(float DeltaSeconds) override;
    Manor::Session Game;
    Manor::Fittings Installed;
    bool Ready=false;
    bool CanResume=false;
    bool InSurvey() const { return SurveyPawn!=nullptr; }
    // The approved player's AnimBP reads the intent. Only sampled physical
    // contact can change ownership, never a request or an animation notify.
    UFUNCTION(BlueprintPure,Category="Pineveil")
    bool CarryTarget(FName& Item,FName& Take,FTransform& Goal,float& MassKg,
        bool& Held,bool& Placing) const;
    FString Message;
    float Feedback=0;
    bool ScreenAt(Manor::Point Where,float Z,FVector2D& Pixel) const;
    bool CareAt(FVector2D& Pixel,float Scale) const;
    bool ToiletAt(FVector2D& Pixel,float Scale) const;
    bool BasinAt(FVector2D& Pixel,float Scale) const;
    bool EntryAt(FVector2D& Pixel,float Scale) const;
    int PanelAt(FVector2D& Pixel,float Scale) const;
    int DishAt(FVector2D& Pixel,float Scale,Manor::BowlPlace* To=nullptr) const;
    bool CleanAt(FVector2D& Pixel,float Scale) const;
    bool KitchenAt(FVector2D& Pixel,float Scale) const;
    FVector HandlePosition() const;
    bool ReadingPlan() const { return Page!=nullptr && Game.CanReadPlan(); }
    bool AtPaper(FVector2D& Pixel,float Scale) const;
    void PaintPlan(AHUD& Hud,float W,float H,float Scale) const;
#if !UE_BUILD_SHIPPING
    void InspectScene(AHUD& Hud,float W,float Scale) const;
#endif
private:
#if !UE_BUILD_SHIPPING
    bool ManualQA=false;
    void SampleRoute();
#endif
    UPROPERTY(Transient)
    TObjectPtr<ACameraActor> Lens;
    UPROPERTY(Transient)
    TObjectPtr<ASkeletalMeshActor> Son;
    UPROPERTY(Transient)
    TObjectPtr<ASkeletalMeshActor> Father;
    UPROPERTY(Transient)
    TObjectPtr<ASkeletalMeshActor> Cup;
    UPROPERTY(Transient)
    TObjectPtr<AActor> Front;
    UPROPERTY(Transient)
    TObjectPtr<AActor> SillTrim;
    UPROPERTY(Transient)
    TObjectPtr<AActor> DoorLeaf;
    UPROPERTY(Transient)
    TObjectPtr<UDirectionalLightComponent> Sun;
    UPROPERTY(Transient)
    TObjectPtr<USkyLightComponent> Sky;
    UPROPERTY(Transient)
    TArray<TObjectPtr<UStaticMeshComponent>> Supports;
    UPROPERTY(Transient)
    TArray<TObjectPtr<AActor>> Screens;
    UPROPERTY(Transient)
    TArray<TObjectPtr<UStaticMeshComponent>> Tableware;
    UPROPERTY(Transient)
    TArray<TObjectPtr<UStaticMeshComponent>> FootSoil;
    bool BindCleaning();
    void ShowCleaning();
    UPROPERTY(Transient)
    TObjectPtr<UStaticMeshComponent> Paper;
    UPROPERTY(Transient)
    TObjectPtr<UTexture2D> Page;
    UPROPERTY(Transient)
    TObjectPtr<UTexture2D> OtherPage;
    int32 SheetNumber=1;
    double SheetZoom=1;
    bool DragPaper=false;
    FVector2D PaperPan=FVector2D::ZeroVector, LastPixel=FVector2D::ZeroVector;
    bool BindPlan(AActor* Store);
    void ShowPlan();
    UTexture2D* LoadDrawing(int32 Number) const;
    void OpenPage(int32 Number);
    bool ReadPaper(FVector2D Mouse,bool Cursor,float W,float H,float Scale);
    bool BuildDresser(AActor* Store,AActor* Dining);
    void ShowDishes();
    bool BuildScreens(AActor* LowRail);
    void ShowScreens();
    bool Supported(Manor::Point Target) const;
    void BindPassages(AActor* Kitchen);
    void BindToilet(AActor* Fixture,AActor* Basin);
    FVector BasinCenter=FVector::ZeroVector;
    FVector ToiletCenter=FVector::ZeroVector;
    FVector2D Focus=FVector2D(798.63,955);
    FVector2D Offset=FVector2D::ZeroVector;
    float Zoom=1.54f, Orbit=0, DesiredOrbit=0, Obscured=0;
    bool OnStick=false;
    bool Suspended=false;
    Manor::FrameClock Clock;
    void InterruptClock();
    int32 TestStage=0;
    double StageTime=0,LastFrameTime=0;
    TArray<double> FrameTimes;
    FKey PendingRelease;
    bool BindStage();
    UPROPERTY(Transient)
    TObjectPtr<ACharacter> SurveyPawn;
    UPROPERTY(Transient)
    TObjectPtr<ACharacter> SurveyResident;
    // Optional authored character, never a second instance of the Table preview.
    TWeakObjectPtr<ACharacter> Housemate;
    FName HousemateId;
    FTransform HousemateStart;
    Manor::ResidentShift HousemateShift;
    Manor::Walker HousemateBody{};
    Manor::Recollection HousemateRecall;
    FManorNavigation HousemateRoute;
    float HousemateDelay=0;
    bool CheckingOther=false;
    bool BindHousemate(AActor& Actor);
    ACharacter* SurveyCharacter(AActor& Actor,const FString& Role) const;
    USkeletalMeshComponent* PlayerBody() const;
    FManorCarry Carry;
    UPROPERTY(Transient)
    TObjectPtr<UManorSurveySave> PendingSlot;
    TMap<FName,TWeakObjectPtr<AActor>> WashMarks;
    TWeakObjectPtr<ACharacter> WashUser;
    // Only a failed approach is suspended. Other household members keep their own route.
    bool ResidentWashBlocked=false, HousemateWashBlocked=false;
    double RetryWashAt=0;
    const ACharacter* PrivateWashUser() const;
    virtual void UpdateHiddenComponents(const FVector& ViewLocation,TSet<FPrimitiveComponentId>& HiddenPrimitives) override;
    void PlanWash();
    bool SelectWash(AActor& Selected);
    void EndWash(bool Blocked);
    void UseWash(ACharacter& Person,float Seconds);
    void ApproachStation(ACharacter& Person,FManorNavigation& Route,const FVector& Destination,float Seconds);
    bool RoomClear(const ACharacter& Person) const;
    TArray<TWeakObjectPtr<AActor>> ServicePoints;
    FManorNavigation ResidentRoute, ClickRoute;
    Manor::GroundMotion PlayerMotion, ResidentMotion, HousemateMotion;
    FManorPenStation Pen;
    FManorGround Garden;
    FManorCropStation Crops;
    FName ErrandItemId;
    TWeakObjectPtr<AActor> ErrandItem;
    Manor::Recollection ResidentRecall;
    float NoticeDelay=0;
    bool CheckingSupply=false;
    double SurveyTime() const;
    bool NoticeSupply(ACharacter& Person,float Seconds,bool AtShelf);
    bool CanCallResident(const ACharacter& Person) const;
    bool PickSurvey(FHitResult& Target) const;
    ACharacter* ResidentTarget(bool CanPick) const;
    void WatchResident(ACharacter* Person);
    ACharacter* VisibleWatch() const;
    TWeakObjectPtr<ACharacter> WatchTarget;
    bool HousemateVisible=false;
    bool AtSupplySite(const ACharacter& Person) const;
    FVector SupplySite(const ACharacter& Person) const;
    bool SurveyVisible=false;
    int SurveyStation(const ACharacter& Person) const;
    int CheckStation(ACharacter& Person,float Seconds,bool Listening);
    void WalkResident(ACharacter& Person,float Seconds,int Contact,bool Listening);
    bool SurveyCanCare() const;
    bool SurveySight(double Height) const;
    bool SurveySight(const ACharacter& Person,double Height) const;
    void UpdateResident(float Seconds);
    double MorningYaw=49;
    float KeyLux=1.25f, AmbientScale=.36f;
    void UpdateDaylight();
    TMap<FName,TWeakObjectPtr<AActor>> Fixtures;
    TMap<FName,FTransform> AtRest;
    FName PrintId;
    TArray<TWeakObjectPtr<AActor>> Cutaway;
    bool BindSurvey();
    void SurveyInput(float Dt);
    void SurveyCheckpoint(bool Read);
    bool BindTablePreview();
    void SurveyPose();
    void SurveyView();
    TOptional<FVector> WalkTo;
    void SurveyInteract(bool Mouse);
    bool AdjustFixture(FName Id,bool Active,bool Restore);
    void SyncStage();
    bool FloorAt(FVector2D Screen, Manor::Point& Point) const;
    void Aim(float Dt);
    void Click(FVector2D Pixel, float Size);
    void Report(const FString& Text);
    FString Slot() const;
    TOptional<Manor::Ecology> Yard;
    unsigned WorldSeed=0;
    void BeginYard();
    void SettleYard();
    bool StoreYard(TArray<double>& Values) const;
    bool RestoreYard(const Manor::Session& Saved,const TArray<double>& Values);
    bool SlotPayload(TArray<uint8>& Bytes) const;
    bool WriteSlot();
    bool ReadSlot();
    void ResetLens();
    void CheckRun(float Dt);
};

UCLASS()
class APineveilHUD : public AHUD
{
    GENERATED_BODY()
public:
    virtual void DrawHUD() override;
};
