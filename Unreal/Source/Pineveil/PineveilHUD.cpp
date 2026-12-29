#include "PineveilPlay.h"
#include "ManorMeterBar.h"
#include "Internationalization/Internationalization.h"
#include "Internationalization/Culture.h"
#include "Engine/Canvas.h"
#include "Engine/Engine.h"
#include "Engine/Font.h"
#include "Engine/World.h"

namespace
{
struct Caption
{
    const TCHAR *Name, *More, *Less;
};
struct Reading
{
    double Manor::Needs::*Value;
    const uint8* Shape;
    int Size;
    Caption Chinese,English;
};
#include "ManorMeterData.inl"
static_assert(UE_ARRAY_COUNT(Meters)==Manor::MeterBar::Count);

void DrawMeters(AHUD& Hud,APineveilController& PC,float W,float Scale,FLinearColor Dark,FLinearColor Gold)
{
    const auto& Body=PC.Game.Home.Player;
    const Manor::MeterBar Bar(W,Scale);
    float X=0,Y=0;
    const int Hover=PC.GetMousePosition(X,Y) ? Bar.Hit(X,Y) : -1;
    Hud.DrawRect(Dark,Bar.Left,Bar.Top,Bar.Cell*Bar.Count,Bar.Height);
    for (int I=0; I<Bar.Count; ++I)
    {
        const auto& Meter=Meters[I];
        const float Center=Bar.Left+(I+.5f)*Bar.Cell;
        const auto Ink=Hover==I ? FLinearColor::White : Gold;
        float Ax=0,Ay=0;
        bool Begin=true;
        for (int J=0; J<Meter.Size; J+=2)
        {
            if (Meter.Shape[J]==255) { Begin=true; continue; }
            const float Bx=Center+(Meter.Shape[J]*.1f-12)*Scale;
            const float By=Bar.Top+(Meter.Shape[J+1]*.1f+4)*Scale;
            if (!Begin) Hud.DrawLine(Ax,Ay,Bx,By,Ink,1.6f*Scale);
            Ax=Bx; Ay=By; Begin=false;
        }
        const float Level=FMath::Clamp(float(Body.*(Meter.Value))*.01f,0.f,1.f);
        Hud.DrawRect(FLinearColor(.18f,.15f,.11f),Center-16*Scale,Bar.Top+33*Scale,32*Scale,3*Scale);
        Hud.DrawRect(Ink,Center-16*Scale,Bar.Top+33*Scale,32*Scale*Level,3*Scale);
    }
    if (Hover<0) return;
    const auto& Item=Meters[Hover];
    const bool English=FInternationalization::Get().GetCurrentLanguage()->GetTwoLetterISOLanguageName()==TEXT("en");
    const auto& Text=English ? Item.English : Item.Chinese;
    const FString Rows[]={Text.Name,FString(TEXT("+   "))+Text.More,FString(TEXT("−   "))+Text.Less};
    auto* Font=GEngine->GetLargeFont();
    float Width=1,Height=1;
    for (const FString& Row:Rows)
    {
        float Tw=0,Th=0;
        Hud.GetTextSize(Row,Tw,Th,Font);
        Width=FMath::Max(Width,Tw);
        Height=FMath::Max(Height,Th);
    }
    const float Size=FMath::Min(.72f*Scale,(W-60*Scale)/Width);
    const float Box=Width*Size+28*Scale,Line=Height*Size+5*Scale;
    const float Left=FMath::Clamp(Bar.Left+Bar.Cell*(Hover+.5f)-Box*.5f,10*Scale,W-Box-10*Scale);
    const float Top=Bar.Top+Bar.Height+5*Scale;
    Hud.DrawRect(Dark,Left,Top,Box,3*Line+16*Scale);
    for (int I=0; I<3; ++I)
        Hud.DrawText(Rows[I],I==0?Gold:FLinearColor::White,Left+14*Scale,Top+9*Scale+I*Line,Font,Size);
}
}

void APineveilHUD::DrawHUD()
{
    Super::DrawHUD();
    auto* PC=Cast<APineveilController>(GetOwningPlayerController());
    if (!PC || !Canvas || !GEngine) return;
    const auto& State=PC->Game;
    const float W=Canvas->SizeX,H=Canvas->SizeY;
    const float Scale=FMath::Max(.5f,FMath::Min(W/1600.f,H/900.f));
    const FLinearColor Gold(.97f,.76f,.4f), Pale(1,.93f,.77f), Dark(.012f,.011f,.008f,.87f);
    auto Label=[&](const FString& Text,float X,float Y,float Factor,const FLinearColor& Ink)
    {
        float Width=0,Height=0;
        auto* Font=GEngine->GetLargeFont();
        GetTextSize(Text,Width,Height,Font,Scale*Factor);
        DrawText(Text,Ink,X-Width*.5f,Y-Height*.5f,Font,Scale*Factor);
    };
    if (PC->ReadingPlan())
    {
        PC->PaintPlan(*this,W,H,Scale);
        return;
    }
    if (!PC->Ready)
    {
        DrawRect(Dark,0,0,W,H);
        Label(TEXT("无法载入庄园场景"),W*.5f,H*.5f,1.2f,Gold);
        return;
    }
    if (!State.Playing)
    {
        DrawRect(FLinearColor(.008f,.009f,.011f,.54f),0,0,W,H);
        Label(TEXT("雾 松 庄 园"),W*.5f,H*.5f-127*Scale,2.2f,Pale);
        for (int I=0; I<2; ++I)
        {
            const float Y=H*.5f+70*I*Scale;
            DrawRect(Dark,W*.5f-155*Scale,Y-26*Scale,310*Scale,52*Scale);
            Label(I ? TEXT("读取存档") : TEXT("进入庄园"),W*.5f,Y,1,I && !PC->CanResume?FLinearColor::Gray:Gold);
        }
    }
    else
    {
        const auto Today=Manor::Date(State.Day);
        const int Minute=int(State.Minute);
        DrawRect(Dark,20*Scale,20*Scale,318*Scale,42*Scale);
        Label(FString::Printf(TEXT("第 %d 年    %02d 月 %02d 日    %02d:%02d"),
            Today.Year,Today.Month,Today.Day,Minute/60,Minute%60),179*Scale,41*Scale,.76f,Pale);
        const float X=115*Scale, Y=H-115*Scale;
        DrawRect(Dark,X-64*Scale,Y-64*Scale,128*Scale,128*Scale);
        for (int I=0; I<4; ++I)
        {
            const auto V=FVector2D(0,-1).GetRotated(I*90);
            const auto Tip=FVector2D(X,Y)+V*(47*Scale);
            for (int Sign=-1; Sign<2; Sign+=2)
            {
                const auto Tail=Tip-V.GetRotated(Sign*46)*(18*Scale);
                DrawLine(Tail.X,Tail.Y,Tip.X,Tip.Y,Gold,2.5f*Scale);
            }
        }
        // Marker follows the actual visible body. No disclosure through a closed door.
        FVector2D At;
        if (!PC->InSurvey() && PC->ScreenAt(State.Player.Feet,Manor::Height(State.Player.Feet),At))
        {
            for (int I=0; I<32; ++I)
            {
                const auto A=FVector2D(1,0).GetRotated(I*11.25);
                const auto B=FVector2D(1,0).GetRotated((I+1)*11.25);
                DrawLine(At.X+A.X*23*Scale,At.Y+A.Y*11*Scale,
                         At.X+B.X*23*Scale,At.Y+B.Y*11*Scale,Gold,1.4f*Scale);
            }
        }
        if (!PC->InSurvey() && State.Watching && State.Visible() && PC->ScreenAt(State.Father.Feet,Manor::Height(State.Father.Feet)+188,At))
            Label(TEXT("父亲"),At.X,At.Y,.8f,Pale);
        if (PC->CareAt(At,Scale))
        {
            const auto& Family=State.Home;
            const float Cx=At.X, Cy=At.Y;
            DrawRect(Dark,Cx-20*Scale,Cy-20*Scale,40*Scale,40*Scale);
            const float Pulse=Scale*(.72f+.07f*FMath::Sin(GetWorld()->GetTimeSeconds()*5));
            float PrevX=Cx,PrevY=Cy-5*Pulse;
            for (int I=1; I<=32; ++I)
            {
                const float T=I*PI/16, Sin=FMath::Sin(T);
                const float NextX=Cx+16*Pulse*Sin*Sin*Sin;
                const float NextY=Cy-Pulse*(13*FMath::Cos(T)-5*FMath::Cos(2*T)-2*FMath::Cos(3*T)-FMath::Cos(4*T));
                DrawLine(PrevX,PrevY,NextX,NextY,Gold,2*Scale);
                PrevX=NextX;
                PrevY=NextY;
            }
            if (Family.Helping)
                DrawRect(Gold,Cx-18*Scale,Cy+16*Scale,36*Scale*Family.Care/Family.HelpMinutes,2*Scale);
        }
        if (PC->InSurvey())
        {
            DrawMeters(*this,*PC,W,Scale,Dark,Gold);
#if !UE_BUILD_SHIPPING
            PC->InspectScene(*this,W,Scale);
#endif
            return;
        }
        if (PC->BasinAt(At,Scale))
        {
            const auto L=At.X-20*Scale,T=At.Y-56*Scale;
            DrawRect(Dark,L,T,40*Scale,40*Scale);
            DrawRect(Gold,L+7*Scale,T+7*Scale,4*Scale,19*Scale);
            DrawRect(Gold,L+9*Scale,T+7*Scale,16*Scale,4*Scale);
            DrawRect(Gold,L+21*Scale,T+10*Scale,4*Scale,4*Scale);
            const float Drop=FMath::Fmod(GetWorld()->GetTimeSeconds()*16.f,10.f);
            DrawRect(Gold,L+22*Scale,T+(15+Drop)*Scale,2*Scale,4*Scale);
            DrawRect(Gold,L+5*Scale,T+28*Scale,30*Scale,3*Scale);
            DrawRect(Gold,L+10*Scale,T+31*Scale,20*Scale,3*Scale);
        }
        else if (PC->ToiletAt(At,Scale))
        {
            const auto L=At.X-20*Scale,T=At.Y-56*Scale;
            DrawRect(Dark,L,T,40*Scale,40*Scale);
            DrawRect(Gold,L+7*Scale,T+7*Scale,7*Scale,13*Scale);
            DrawRect(Gold,L+8*Scale,T+21*Scale,23*Scale,4*Scale);
            DrawRect(Gold,L+12*Scale,T+24*Scale,14*Scale,5*Scale);
            DrawRect(Gold,L+13*Scale,T+28*Scale,8*Scale,5*Scale);
            const auto Lid=FVector2D(17,0).GetRotated(-40-38*FMath::Sin(GetWorld()->GetTimeSeconds()*4.f));
            DrawLine(L+14*Scale,T+20*Scale,L+(14+Lid.X)*Scale,T+(20+Lid.Y)*Scale,Gold,2*Scale);
        }
        if (PC->KitchenAt(At,Scale))
        {
            const float L=At.X-20*Scale,T=At.Y-60*Scale;
            DrawRect(Dark,L,T,40*Scale,40*Scale);
            const float Phase=.5f+.5f*FMath::Sin(GetWorld()->GetTimeSeconds()*4.f);
            const float Y=T+(8+9*(State.Location==Manor::Place::Hand?Phase:1-Phase))*Scale;
            DrawLine(L+5*Scale,T+33*Scale,L+35*Scale,T+33*Scale,Gold,2*Scale);
            DrawRect(Gold,L+10*Scale,Y,16*Scale,14*Scale);
            DrawRect(Dark,L+12*Scale,Y,12*Scale,12*Scale);
            DrawRect(Gold,L+26*Scale,Y+2*Scale,6*Scale,8*Scale);
            DrawRect(Dark,L+26*Scale,Y+4*Scale,4*Scale,4*Scale);
        }
        const bool Reading=PC->AtPaper(At,Scale);
        const bool Cleaning=PC->CleanAt(At,Scale);
        const int Item=Cleaning ? State.Dishes.Held() : Reading ? Manor::Storage::Plan : PC->DishAt(At,Scale);
        if (Item==Manor::Storage::Plan)
        {
            const auto P=At-FVector2D(22,62)*Scale;
            const float Cycle=.5f+.5f*FMath::Sin(GetWorld()->GetTimeSeconds()*4.f);
            const float Lift=Reading ? 0 : (State.CanReadPlan()?Cycle:1-Cycle)*9;
            const float Spread=Reading ? 9*Cycle : 0;
            DrawRect(Dark,P.X,P.Y,44*Scale,44*Scale);
            DrawRect(Gold,P.X+(12-Spread)*Scale,P.Y+(7+Lift)*Scale,(20+Spread*2)*Scale,22*Scale);
            DrawRect(Dark,P.X+21*Scale,P.Y+(7+Lift)*Scale,2*Scale,22*Scale);
            for (int I=0; I<3; ++I)
                DrawRect(Dark,P.X+(14-Spread)*Scale,P.Y+(12+Lift+4*I)*Scale,(5+Spread)*Scale,Scale);
        }
        else if (Item>=0)
        {
            const float L=At.X-20*Scale,T=At.Y-60*Scale;
            const float Phase=.5f+.5f*FMath::Sin(GetWorld()->GetTimeSeconds()*4.f);
            const float Y=T+(7+10*(State.Dishes.Held()>=0 ? Phase : 1-Phase))*Scale;
            DrawRect(Dark,L,T,40*Scale,40*Scale);
            DrawLine(L+5*Scale,T+33*Scale,L+35*Scale,T+33*Scale,Gold,2*Scale);
            if (Manor::Storage::Tool(Item))
            {
                const float Head=L+(Cleaning?12+13*Phase:16)*Scale;
                const float Floor=Cleaning?T+31*Scale:Y+11*Scale;
                DrawLine(Head,Floor-7*Scale,L+26*Scale,Floor-24*Scale,Gold,2*Scale);
                for (int I=-2; I<=2; ++I)
                    DrawLine(Head+I*Scale,Floor-8*Scale,Head+I*3.5f*Scale,
                        Floor-(Item==Manor::Storage::Mop && I%2 ? 2:0)*Scale,Gold,2*Scale);
            }
            else if (Item==Manor::Storage::Chopsticks)
            {
                DrawLine(L+6*Scale,Y+9*Scale,L+31*Scale,Y-3*Scale,Gold,2*Scale);
                DrawLine(L+9*Scale,Y+13*Scale,L+35*Scale,Y+2*Scale,Gold,2*Scale);
            }
            else
            {
                const bool Flat=Item==Manor::Storage::Plate;
                const float Lip=Y+(Flat?6:0)*Scale,Base=Y+11*Scale;
                DrawLine(L+7*Scale,Lip,L+33*Scale,Lip,Gold,2*Scale);
                DrawLine(L+7*Scale,Lip,L+15*Scale,Base,Gold,2*Scale);
                DrawLine(L+33*Scale,Lip,L+25*Scale,Base,Gold,2*Scale);
                DrawLine(L+15*Scale,Base,L+25*Scale,Base,Gold,3*Scale);
            }
        }
        const int Panel=PC->PanelAt(At,Scale);
        if (Panel>=0 || PC->EntryAt(At,Scale))
        {
            const float L=At.X-15*Scale,T=At.Y-61*Scale;
            DrawRect(Dark,L-5*Scale,T-4*Scale,40*Scale,45*Scale);
            const float Swing=.5f+.5f*FMath::Sin(GetWorld()->GetTimeSeconds()*4.f);
            const bool Opened=Panel>=0 ? State.Map.Gap[Panel]>.5f : State.Door;
            const float Open=Opened?1-Swing:Swing;
            DrawLine(L,T,L,T+34*Scale,Gold,2*Scale);
            DrawLine(L,T,L+26*Scale,T,Gold,2*Scale);
            DrawLine(L+26*Scale,T,L+26*Scale,T+34*Scale,Gold,2*Scale);
            if (Panel<0) DrawRect(Gold,L+3*Scale,T+3*Scale,(21-16*Open)*Scale,28*Scale);
            else
            {
                const float Span=(9-7*Open)*Scale;
                DrawRect(Gold,L+3*Scale,T+3*Scale,Span,28*Scale);
                DrawRect(Gold,L+23*Scale-Span,T+3*Scale,Span,28*Scale);
            }
        }
        DrawMeters(*this,*PC,W,Scale,Dark,Gold);
#if !UE_BUILD_SHIPPING
        PC->InspectScene(*this,W,Scale);
#endif
    }
    if (PC->Feedback>0) Label(PC->Message,W*.5f,H*.82f,.85f,Pale);
}
