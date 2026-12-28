#include "PineveilPlay.h"
#include "Animation/SkeletalMeshActor.h"
#include "Components/SkeletalMeshComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/StaticMesh.h"
#include "Engine/Texture2D.h"
#include "Engine/World.h"
#include "ImageUtils.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Misc/Paths.h"

namespace
{
constexpr double PaperThickness=.34;
constexpr double Margin=32;
constexpr double ToolRadius=23;
FVector2D PageSize(const UTexture2D& Texture,double W,double H,double Scale,double Zoom)
{
    const FVector2D Pixels(Texture.GetSizeX(), Texture.GetSizeY());
    return Pixels*(Zoom*FMath::Min((W-2*Margin*Scale)/Pixels.X,(H-2*Margin*Scale)/Pixels.Y));
}

FVector2D Tool(int Index,double W,double H,double Scale)
{
    return {W*.5+(Index-1)*68*Scale,H-Margin*Scale};
}
}

// The world object is the folded A3 packet. The unfolded image is loaded
// only for a reader who actually has the packet in hand.
bool APineveilController::BindPlan(AActor* Store)
{
    auto* Shape=LoadObject<UStaticMesh>(nullptr,TEXT("/Engine/BasicShapes/Cube.Cube"));
    if (!Shape || !Store) return false;
    auto* Packet=GetWorld()->SpawnActor<AActor>();
    if (!Packet) return false;
    auto* Root=NewObject<USceneComponent>(Packet);
    Packet->SetRootComponent(Root);
    Root->SetMobility(EComponentMobility::Movable);
    Root->RegisterComponent();
    auto Piece=[&](FVector Position,FVector Size,FLinearColor Color)
    {
        auto* Mesh=NewObject<UStaticMeshComponent>(Packet);
        Mesh->SetupAttachment(Root);
        Mesh->SetMobility(EComponentMobility::Movable);
        Mesh->SetStaticMesh(Shape);
        Mesh->SetCollisionEnabled(ECollisionEnabled::NoCollision);
        Mesh->SetRelativeLocation(Position);
        Mesh->SetRelativeScale3D(Size*.01);
        if (auto* Mat=Mesh->CreateDynamicMaterialInstance(0))
            Mat->SetVectorParameterValue(TEXT("Color"),Color);
        Mesh->RegisterComponent();
        return Mesh;
    };
    const FLinearColor Ink(.025f,.12f,.15f);
    Paper=Piece({0,0,0},{21,14.85,PaperThickness},{.85f,.81f,.68f});
    Piece({-9.4,0,.05},{1.25,14.91,.49},Ink);
    Piece({.4,-5,.2},{15.8,.24,.04},Ink);
    Piece({.4,5,.2},{15.8,.24,.04},Ink);
    Piece({5.8,3.85,.2},{5,1.6,.04},Ink);
    return Paper!=nullptr;
}

void APineveilController::ShowPlan()
{
    using namespace Manor;
    if (!Paper || !Son) return;
    const auto P=Game.Dishes.At(Storage::Plan,Game.Map.Parts());
    auto* Packet=Paper->GetOwner();
    const bool Held=Game.Dishes.Items[Storage::Plan].Place==BowlPlace::Held;
    if (!InSurvey()) Packet->SetActorHiddenInGame(!Held && (Outside(P)!=Outside(Game.Player.Feet) || !Game.Sees(P)));
    if (Held)
    {
        const auto Hand=Son->GetSkeletalMeshComponent()->GetSocketLocation(TEXT("Hand_R"));
        const FVector Dir(Game.Player.Facing.X,Game.Player.Facing.Y,0);
        Packet->SetActorLocationAndRotation(Hand+Dir*7-FVector(0,0,1.4),Dir.Rotation()+FRotator(-16,0,8));
        return;
    }
    const auto Along=Game.Dishes.Items[Storage::Plan].Place==BowlPlace::Shelf ?
        Game.Map.Parts().Store.Vector(Storage::Along) : Storage::Along;
    Packet->SetActorLocationAndRotation({P.X,P.Y,Game.Dishes.BaseHeight(Storage::Plan)+PaperThickness*.5},
        FVector(Along.X,Along.Y,0).Rotation());
}

bool APineveilController::AtPaper(FVector2D& Pixel,float Scale) const
{
    float X=0,Y=0;
    if (!Game.CanReadPlan() || !Paper || !GetMousePosition(X,Y) ||
        !ProjectWorldLocationToScreen(Paper->GetComponentLocation(),Pixel)) return false;
    return (Pixel-FVector2D(X,Y)).Size()<=Scale*FMath::Max(15.f,14*Zoom/1.54f);
}

UTexture2D* APineveilController::LoadDrawing(int32 Number) const
{
    const FString Name=InSurvey()?FString::Printf(TEXT("PV-01-N01-%d.png"),Number)
        :FString::Printf(TEXT("Pineveil-01-%d.png"),Number);
    const FString File=FPaths::Combine(FPaths::ProjectDir(),TEXT("Plans"),Name);
    auto* Loaded=FImageUtils::ImportFileAsTexture2D(File);
    if (Loaded && Loaded->GetSizeX()==(InSurvey()?3638:2573) &&
        Loaded->GetSizeY()==(InSurvey()?2573:3638)) return Loaded;
    UE_LOG(LogTemp,Error,TEXT("PINEVEIL missing or invalid sheet %s"),*Name);
    return nullptr;
}

void APineveilController::OpenPage(int32 Number)
{
    if (!Game.CanReadPlan() || Number<1 || Number>2) return;
    if (Page && OtherPage && SheetNumber!=Number)
    {
        Swap(Page,OtherPage);
        SheetNumber=Number;
        DragPaper=false;
        SheetZoom=1;
        PaperPan=FVector2D::ZeroVector;
        return;
    }
    auto* Loaded=LoadDrawing(Number);
    if (!Loaded)
    {
        Report(TEXT("无法打开图纸"));
        return;
    }
    OtherPage=Page;
    Page=Loaded;
    SheetNumber=Number;
    SheetZoom=1;
    PaperPan=FVector2D::ZeroVector;
    OnStick=DragPaper=false;
    Game.Path={};
}

bool APineveilController::ReadPaper(FVector2D Mouse,bool Cursor,float W,float H,float Scale)
{
    if (!Game.CanReadPlan()) { Page=nullptr; OtherPage=nullptr; return false; }
    const bool Clicked=Cursor && WasInputKeyJustPressed(EKeys::LeftMouseButton);
    if (!Page)
    {
        FVector2D Pixel;
        if (!WasInputKeyJustPressed(EKeys::Tab) && !(Clicked && AtPaper(Pixel,Scale))) return false;
        OpenPage(1);
        return true;
    }
    const auto Hit=[&](int N){ return Clicked && (Tool(N,W,H,Scale)-Mouse).Size()<=ToolRadius*Scale; };
    if (Hit(1) || WasInputKeyJustPressed(EKeys::Escape) || WasInputKeyJustPressed(EKeys::RightMouseButton)
        || WasInputKeyJustPressed(EKeys::Tab))
    {
        Page=nullptr;
        OtherPage=nullptr;
        DragPaper=false;
        return true;
    }
    if (Hit(0) || Hit(2) || WasInputKeyJustPressed(EKeys::Left) || WasInputKeyJustPressed(EKeys::Right))
    {
        OpenPage(3-SheetNumber);
        return true;
    }
    const int Wheel=int(WasInputKeyJustPressed(EKeys::MouseScrollUp))-int(WasInputKeyJustPressed(EKeys::MouseScrollDown));
    if (Clicked) { DragPaper=true; LastPixel=Mouse; }
    if (!Cursor || !IsInputKeyDown(EKeys::LeftMouseButton)) DragPaper=false;
    if (DragPaper) { PaperPan+=Mouse-LastPixel; LastPixel=Mouse; }
    if (Cursor && Wheel)
    {
        const double Old=SheetZoom;
        SheetZoom=FMath::Clamp(Old*(Wheel>0?1.25:.8),1.,8.);
        PaperPan+=(Mouse-FVector2D(W*.5,H*.5)-PaperPan)*(1.-SheetZoom/Old);
    }
    const auto Size=PageSize(*Page,W,H,Scale,SheetZoom);
    const double DX=FMath::Max(0.,(Size.X-W)*.5+Margin*Scale);
    const double DY=FMath::Max(0.,(Size.Y-H)*.5+Margin*Scale);
    PaperPan.X=FMath::Clamp(PaperPan.X,-DX,DX);
    PaperPan.Y=FMath::Clamp(PaperPan.Y,-DY,DY);
    return true;
}

void APineveilController::PaintPlan(AHUD& Hud,float W,float H,float Scale) const
{
    if (!ReadingPlan()) return;
    const auto Size=PageSize(*Page,W,H,Scale,SheetZoom);
    const auto Top=(FVector2D(W,H)-Size)*.5+PaperPan;
    const FLinearColor Ink(.012f,.035f,.042f,.96f), Brass(.95f,.8f,.45f);
    Hud.DrawRect(Ink,0,0,W,H);
    Hud.DrawTexture(Page.Get(),Top.X,Top.Y,Size.X,Size.Y,0,0,1,1);
    for (int N=0; N<3; ++N)
    {
        const auto P=Tool(N,W,H,Scale);
        Hud.DrawRect(Ink,P.X-23*Scale,P.Y-23*Scale,46*Scale,46*Scale);
        for (int Sign : {-1,1})
        {
            const float End=N==1?9:8*(N-1);
            Hud.DrawLine(P.X-End*Scale,P.Y-Sign*10*Scale,P.X+End*Scale,
                P.Y+(N==1 ? Sign*10*Scale : 0),Brass,2*Scale);
        }
    }
}
