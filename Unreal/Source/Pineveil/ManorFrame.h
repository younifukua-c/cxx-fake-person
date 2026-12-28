#pragma once

namespace Manor
{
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
