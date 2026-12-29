#pragma once

namespace Manor
{
// Wall intervals between controller ticks, independent of the game clock.
// The caller sorts its own QA buffer once, after measurement has stopped.
struct FrameReport
{
    double TotalMs=0,Fps=0,LowOne=0,P50=0,P95=0,P99=0,Worst=0;
    int Over60=0,Over30=0;
    bool ReadSorted(const double* Ms,int Count)
    {
        *this=FrameReport{};
        if (!Ms || Count<=0) return false;
        const int Slow=(Count+99)/100;
        double Tail=0;
        for (int I=0; I<Count; ++I)
        {
            if (!(Ms[I]>0) || (I && Ms[I]<Ms[I-1])) return false;
            TotalMs+=Ms[I];
            if (I>=Count-Slow) Tail+=Ms[I];
            if (Ms[I]>1000./60) ++Over60;
            if (Ms[I]>1000./30) ++Over30;
        }
        Fps=Count*1000./TotalMs;
        LowOne=Slow*1000./Tail;
        P50=Ms[(50LL*Count-1)/100];
        P95=Ms[(95LL*Count-1)/100];
        P99=Ms[(99LL*Count-1)/100];
        Worst=Ms[Count-1];
        return true;
    }
};

// Only the live PC clock filters wall time. Deterministic replays and tests
// can still explicitly advance complete intervals through Session::Step.
struct FrameClock
{
    static constexpr float LongFrame=3.f;
    bool Interrupted=false;
    void Suspend() { Interrupted=true; }
    bool Accept(bool Foreground,bool Paused,float Seconds)
    {
        if (!Foreground || Paused) { Suspend(); return false; }
        const bool Resuming=Interrupted;
        Interrupted=false;
        // A breakpoint, sleep or a blocked window is not accelerated play.
        // Never put this time into the next frame's movement budget.
        return !Resuming && Seconds>0 && Seconds<=LongFrame;
    }
};
}
