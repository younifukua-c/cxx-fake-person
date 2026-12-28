#include "PineveilPlay.h"
#include "Engine/Canvas.h"
#include "Engine/Engine.h"
#include "Engine/Font.h"
#include "Engine/World.h"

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
        if (PC->ScreenAt(State.Player.Feet,Manor::Height(State.Player.Feet),At))
        {
            for (int I=0; I<32; ++I)
            {
                const auto A=FVector2D(1,0).GetRotated(I*11.25);
                const auto B=FVector2D(1,0).GetRotated((I+1)*11.25);
                DrawLine(At.X+A.X*23*Scale,At.Y+A.Y*11*Scale,
                         At.X+B.X*23*Scale,At.Y+B.Y*11*Scale,Gold,1.4f*Scale);
            }
        }
        if (State.Watching && State.Visible() && PC->ScreenAt(State.Father.Feet,Manor::Height(State.Father.Feet)+188,At))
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
        if (PC->ProjectWorldLocationToScreen(PC->HandlePosition(),At))
        {
            float Mx=0,My=0;
            if (PC->GetMousePosition(Mx,My) && (At-FVector2D(Mx,My)).Size()<25*Scale)
            {
                const float L=At.X-15*Scale,T=At.Y-61*Scale;
                DrawRect(Dark,L-5*Scale,T-4*Scale,40*Scale,45*Scale);
                const float Swing=.5f+.5f*FMath::Sin(GetWorld()->GetTimeSeconds()*4.f);
                const float Open=State.Door?1-Swing:Swing;
                DrawLine(L,T,L,T+34*Scale,Gold,2*Scale);
                DrawLine(L,T,L+26*Scale,T,Gold,2*Scale);
                DrawLine(L+26*Scale,T,L+26*Scale,T+34*Scale,Gold,2*Scale);
                DrawRect(Gold,L+3*Scale,T+3*Scale,(21-16*Open)*Scale,28*Scale);
            }
        }
    }
    if (PC->Feedback>0) Label(PC->Message,W*.5f,H*.82f,.85f,Pale);
}
